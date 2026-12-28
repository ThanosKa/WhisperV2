import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { z } from "zod";
import type { WindowName } from "@/main/window/window-manager";
import type { ListenState } from "@/shared/ipc-channels";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import { PREFIX } from "@/shared/summary-prompts";
import { startFakeSoniox, type FakeSoniox } from "@/tests/support/fake-soniox";
import {
  buildListen,
  closeSoniox,
  holdAnswers,
  signedIn,
  type ListenWorld,
} from "@/tests/support/listen-setup";

let soniox: FakeSoniox;
let w: ListenWorld;

const sentTo = (window: WindowName, channel: string): unknown[] =>
  w.windows
    .eventsTo(window)
    .filter(([sent]) => sent === channel)
    .map(([, payload]) => payload);

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

const shown = () => ({
  header: sentTo("header", "listen:state-changed").at(-1),
  listen: sentTo("listen", "listen:state-changed").at(-1),
});

const both = (state: ListenState) => ({ header: state, listen: state });

const currentSessionId = (): SessionId => {
  const { sessionId } = w.listenService.getCurrentSessionData();
  if (typeof sessionId !== "string") throw new Error("No listen session");
  return SessionIdSchema.parse(sessionId);
};

beforeAll(async () => {
  soniox = await startFakeSoniox();
});

afterAll(async () => {
  await soniox.stop();
});

beforeEach(() => {
  soniox.connections.length = 0;
  w = buildListen({ sonioxUrl: soniox.url });
});

afterEach(async () => {
  await closeSoniox({ soniox, listenService: w.listenService });
  w.closeDatabase();
});

describe("Listen button", () => {
  test("Listen opens Soniox, starts a listen session and tells both windows", async () => {
    await w.listenService.act({ action: "start" });

    expect(shown()).toEqual(both({ status: "inSession", resumed: false }));
    expect(sentTo("listen", "listen:change-capture-state")).toContainEqual({
      status: "start",
    });
    expect(w.windows.requests).toContainEqual({
      method: "setVisibility",
      window: "listen",
      visible: true,
    });

    expect(w.whisperApp.requests).toContain("POST /api/stt/lease");
    expect(soniox.connections.map((connection) => connection.stream)).toEqual([
      "me",
      "them",
    ]);
    expect(soniox.latestOf("me").received[0]).toMatchObject({ kind: "config" });

    const session = w.repositories.session.getById(currentSessionId());
    expect(session).toMatchObject({
      uid: "user-1",
      session_type: "listen",
      ended_at: null,
    });
    expect(w.listenService.isListening()).toBe(true);
  });

  test("Stop pauses capture and keeps Soniox open; Resume restarts capture", async () => {
    await w.listenService.act({ action: "start" });

    await w.listenService.act({ action: "pause" });
    expect(shown()).toEqual(both({ status: "paused" }));
    expect(w.listenService.isListening()).toBe(true);

    await w.listenService.act({ action: "resume" });
    expect(shown()).toEqual(both({ status: "inSession", resumed: true }));
  });

  test("Listen during an active session reopens the window without new Soniox connections", async () => {
    await w.listenService.act({ action: "start" });
    const sessionId = w.listenService.getCurrentSessionData().sessionId;

    await w.listenService.act({ action: "start" });

    expect(shown()).toEqual(both({ status: "inSession", resumed: false }));
    expect(soniox.connections).toHaveLength(2);
    expect(w.listenService.getCurrentSessionData().sessionId).toBe(sessionId);
  });

  test("Listen during a session that was paused and resumed starts a rebuilt window afresh, like any other session", async () => {
    await w.listenService.act({ action: "start" });
    await w.listenService.act({ action: "pause" });
    await w.listenService.act({ action: "resume" });

    await w.listenService.act({ action: "start" });

    expect(shown()).toEqual(both({ status: "inSession", resumed: false }));
  });

  test("Done finishes both Soniox streams, ends the session and saves the meeting summary from the LLM", async () => {
    w.answer.mockResolvedValue({
      kind: "answered",
      text: '```json\n{"title":"Quarterly planning","summary":"We planned Q3.","key_topics":["budget"],"action_items":["Send deck"]}\n```',
    });
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();
    soniox.partial({ stream: "me", text: "Let us plan the third quarter" });
    soniox.endTurn({ stream: "me" });
    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).transcripts(),
      ).toHaveLength(1),
    );
    const connections = [soniox.latestOf("me"), soniox.latestOf("them")];

    await w.listenService.act({ action: "finish" });

    expect(shown()).toEqual(both({ status: "beforeSession" }));
    await vi.waitFor(() =>
      connections.forEach((connection) =>
        expect(connection.received).toContainEqual({ kind: "end" }),
      ),
    );
    expect(w.listenService.isListening()).toBe(false);
    expect(w.listenService.getCurrentSessionData().conversationHistory).toEqual(
      [],
    );
    expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
      expect.any(Number),
    );

    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.title).toBe(
        "Quarterly planning",
      ),
    );
    expect(w.answer).toHaveBeenCalledWith({
      kind: "summary",
      presetId: "comprehensive_summary",
      personalization: "",
      transcript: "Me: Let us plan the third quarter",
    });
    expect(w.repositories.conversations.of(sessionId).summary()).toMatchObject({
      tldr: "We planned Q3.",
      bullet_json: '["budget"]',
      action_json: '["Send deck"]',
      model: "comprehensive_summary",
    });
  });

  test("Done saves a placeholder summary before it ends the session when the LLM answer is not JSON, and keeps the title the user gave (B23)", async () => {
    const answer = holdAnswers(w);
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();
    soniox.partial({ stream: "them", text: "Hello there everyone" });
    soniox.endTurn({ stream: "them" });
    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).transcripts(),
      ).toHaveLength(1),
    );
    w.repositories.session.updateTitle({
      id: SessionIdSchema.parse(sessionId),
      title: "Renamed during the call",
    });

    await w.listenService.act({ action: "finish" });
    expect(w.repositories.session.getById(sessionId)?.ended_at).toBeNull();
    answer("Sorry, I cannot help with that.");

    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );
    expect(w.repositories.conversations.of(sessionId).summary()).toMatchObject({
      tldr: "Meeting transcript analysis completed. 1 conversation turn recorded.",
      text: "Sorry, I cannot help with that.",
      bullet_json: '["Meeting recorded"]',
      action_json: "[]",
    });
    expect(w.repositories.session.getById(sessionId)?.title).toBe(
      "Renamed during the call",
    );
  });
});

describe("Starting a session", () => {
  test("fails without a signed-in desktop session and leaves the header before the session", async () => {
    w.user.current = { kind: "signedOut" };
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      const request = w.listenService.act({ action: "start" });
      await vi.runAllTimersAsync();
      await request;
    } finally {
      vi.useRealTimers();
      w.user.current = signedIn;
    }

    expect(shown()).toEqual(both({ status: "beforeSession" }));
    expect(sentTo("listen", "listen:change-capture-state")).not.toContainEqual({
      status: "start",
    });
    expect(soniox.connections).toHaveLength(0);
  });
});

describe("Sessions left open", () => {
  const leftOpenYesterday = ({ type }: { type: "listen" | "ask" }) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
      const sessionId = w.repositories.session.create({
        userId: "user-1",
        type,
      });
      if (!sessionId) throw new Error("No session created");
      vi.setSystemTime(new Date("2026-11-27T10:30:00Z"));
      w.repositories.conversations.record.transcript({
        sessionId,
        stream: "me",
        text: "Last thing said",
      });
      return sessionId;
    } finally {
      vi.useRealTimers();
    }
  };

  test("Listen starts a new session and ends the old one at its last line", async () => {
    const old = leftOpenYesterday({ type: "listen" });

    await w.listenService.act({ action: "start" });

    expect(currentSessionId()).not.toBe(old);
    expect(w.repositories.session.getById(old)?.ended_at).toBe(
      Date.parse("2026-11-27T10:30:00Z") / 1000,
    );
    expect(
      w.repositories.session.getById(currentSessionId())?.ended_at,
    ).toBeNull();
  });

  test("Listen does not turn an open question into the meeting", async () => {
    const question = leftOpenYesterday({ type: "ask" });

    await w.listenService.act({ action: "start" });

    expect(currentSessionId()).not.toBe(question);
    expect(w.repositories.session.getById(question)).toMatchObject({
      session_type: "ask",
      ended_at: null,
    });
  });

  test("Listen again after a refused start keeps the same session", async () => {
    w.whisperApp.refuseLeasesWith({
      status: 429,
      body: {
        ok: false,
        code: "STT_AUDIO_QUOTA_EXCEEDED",
        reason: "out_of_credits",
        message: "Transcription stopped",
      },
    });

    await w.listenService.act({ action: "start" });
    await w.listenService.act({ action: "start" });

    expect(
      w.repositories.conversations
        .forUser("user-1")
        .list()
        .filter(
          (row) => row.session_type === "listen" && row.ended_at === null,
        ),
    ).toHaveLength(1);
  });

  test("Listen again after a limit stopped it goes on with everything the session heard", async () => {
    const conversation = () =>
      w.listenService.getCurrentSessionData().conversationHistory;
    const say = async (text: string) => {
      const heard = conversation().length;
      soniox.partial({ stream: "them", text });
      soniox.endTurn({ stream: "them" });
      await vi.waitFor(() => expect(conversation()).toHaveLength(heard + 1));
    };
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();
    await say("Can you ship on Friday?");
    await say("Yes.");
    w.whisperApp.refuseLeasesWith({
      status: 429,
      body: {
        ok: false,
        code: "STT_AUDIO_QUOTA_EXCEEDED",
        reason: "daily_limit",
        message: "Transcription stopped",
      },
    });
    soniox.expireLease({ stream: "me" });
    await vi.waitFor(() =>
      expect(w.listenService.getCurrentSessionData().sessionId).toBeNull(),
    );
    w.whisperApp.grantLeases();

    await w.listenService.act({ action: "start" });
    expect(currentSessionId()).toBe(sessionId);
    await say("Then we ship on Friday.");

    expect(conversation()).toEqual([
      "them: Can you ship on Friday?",
      "them: Yes.",
      "them: Then we ship on Friday.",
    ]);
  });
});

describe("Asking for a lease", () => {
  const leaseAsks = () =>
    w.whisperApp.requests.filter((request) => request === "POST /api/stt/lease")
      .length;

  test("a lease that fails is asked for again, and Listen starts", async () => {
    w.whisperApp.answerOnceWith({
      path: "/api/stt/lease",
      status: 503,
      body: {},
    });

    await w.listenService.act({ action: "start" });

    expect(leaseAsks()).toBe(2);
    expect(shown()).toEqual(both({ status: "inSession", resumed: false }));
    expect(w.listenService.isListening()).toBe(true);
  });

  test("Listen gives up after ten failed lease attempts and leaves the header before the session", async () => {
    w.whisperApp.refuseLeasesWith({ status: 503, body: {} });
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      const request = w.listenService.act({ action: "start" });
      await vi.runAllTimersAsync();
      await request;
    } finally {
      vi.useRealTimers();
    }

    expect(leaseAsks()).toBe(10);
    expect(shown()).toEqual(both({ status: "beforeSession" }));
    expect(soniox.connections).toHaveLength(0);
  });

  test("a lease refused for Credits is not asked for again", async () => {
    w.whisperApp.refuseLeasesWith({
      status: 429,
      body: {
        ok: false,
        code: "STT_AUDIO_QUOTA_EXCEEDED",
        reason: "out_of_credits",
        message: "Transcription stopped",
      },
    });

    await w.listenService.act({ action: "start" });

    expect(leaseAsks()).toBe(1);
  });
});

describe("macOS system audio", () => {
  const onPlatform = async <T>({
    platform,
    run,
  }: {
    platform: NodeJS.Platform;
    run: () => Promise<T>;
  }): Promise<T> => {
    const real = Object.getOwnPropertyDescriptor(process, "platform");
    Object.defineProperty(process, "platform", { value: platform });
    try {
      return await run();
    } finally {
      if (real) Object.defineProperty(process, "platform", real);
    }
  };

  test("starting it off macOS answers that it is macOS only", async () => {
    const result = await onPlatform({
      platform: "win32",
      run: () => w.listenService.startSystemAudio(),
    });

    expect(result).toEqual({
      success: false,
      error: "macOS audio capture only available on macOS",
    });
  });

  test("starting it on macOS answers success, even before Listen has streams", async () => {
    const result = await onPlatform({
      platform: "darwin",
      run: () => w.listenService.startSystemAudio(),
    });

    expect(result).toEqual({ success: true, error: null });
  });

  test("stopping it answers success", async () => {
    expect(await w.listenService.stopSystemAudio()).toEqual({
      success: true,
    });
  });
});

describe("Restarting fast", () => {
  test("quitting while the lease is on its way takes no second lease", async () => {
    const releaseLeases = w.whisperApp.holdLeases();
    const starting = w.listenService.act({ action: "start" });
    await vi.waitFor(() =>
      expect(w.whisperApp.requests).toContain("POST /api/stt/lease"),
    );

    const quitting = w.listenService.stopAudioCapture();
    releaseLeases();
    await Promise.all([starting, quitting]);
    await settle();

    expect(
      w.whisperApp.requests.filter(
        (request) => request === "POST /api/stt/lease",
      ),
    ).toHaveLength(1);
    expect(w.listenService.isListening()).toBe(false);
    expect(shown()).toEqual(both({ status: "beforeSession" }));
  });

  test("quitting while someone speaks saves their words and leaves the session to offer next time", async () => {
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();
    const saved = () =>
      w.repositories.conversations
        .of(sessionId)
        .transcripts()
        .map((row) => row.text);
    soniox.partial({ stream: "me", text: "The first sentence is done" });
    soniox.endTurn({ stream: "me" });
    await vi.waitFor(() => expect(saved()).toHaveLength(1));
    soniox.partial({ stream: "me", text: "And the second one is still" });
    await vi.waitFor(() =>
      expect(sentTo("listen", "listen:stt-update")).toContainEqual(
        expect.objectContaining({ text: "And the second one is still" }),
      ),
    );

    await w.listenService.stopAudioCapture();

    expect(saved()).toEqual([
      "The first sentence is done",
      "And the second one is still",
    ]);
    expect(w.repositories.session.getById(sessionId)?.ended_at).toBeNull();
    expect(w.repositories.conversations.of(sessionId).summary()).toBeNull();
    expect(w.listenService.getCurrentSessionData().sessionId).toBeNull();
  });

  test("quitting during Done waits for the session to end and its summary to be saved", async () => {
    w.answer.mockResolvedValue({
      kind: "answered",
      text: '{"title":"Planning","summary":"We planned."}',
    });
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();
    soniox.partial({ stream: "me", text: "Let us plan the quarter" });
    soniox.endTurn({ stream: "me" });
    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).transcripts(),
      ).toHaveLength(1),
    );

    const finishing = w.listenService.act({ action: "finish" });
    await w.listenService.stopAudioCapture();

    expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
      expect.any(Number),
    );
    expect(w.repositories.conversations.of(sessionId).summary()).toMatchObject({
      tldr: "We planned.",
    });
    await finishing;
  });

  test("Listen while the last Done's summary is being written starts a new session, which the summary leaves open", async () => {
    const answer = holdAnswers(w);
    await w.listenService.act({ action: "start" });
    const done = currentSessionId();
    soniox.partial({ stream: "me", text: "The first meeting" });
    soniox.endTurn({ stream: "me" });
    await vi.waitFor(() =>
      expect(w.repositories.conversations.of(done).transcripts()).toHaveLength(
        1,
      ),
    );
    await w.listenService.act({ action: "finish" });

    await w.listenService.act({ action: "start" });
    const next = currentSessionId();
    answer();

    expect(next).not.toBe(done);
    await vi.waitFor(() =>
      expect(w.repositories.session.getById(done)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );
    expect(w.repositories.session.getById(next)?.ended_at).toBeNull();
  });

  test("a quick Done then Listen keeps the new session when the old socket closes late", async () => {
    await w.listenService.act({ action: "start" });
    const old = soniox.latestOf("me");
    old.holdIncoming();

    await w.listenService.act({ action: "finish" });
    await w.listenService.act({ action: "start" });
    const fresh = soniox.latestOf("me");
    expect(fresh).not.toBe(old);
    expect(shown()).toEqual(both({ status: "inSession", resumed: false }));

    old.releaseIncoming();
    await old.closed;
    await settle();

    expect(w.listenService.isListening()).toBe(true);
    expect(
      await w.listenService.sendAudio({
        stream: "me",
        data: "CCCC",
        mimeType: undefined,
      }),
    ).toEqual({ success: true });
    await vi.waitFor(() =>
      expect(fresh.received).toContainEqual({
        kind: "audio",
        bytes: Buffer.from("CCCC", "base64"),
      }),
    );
  });
});

describe("Live transcription", () => {
  test("partials go to the window, and a completed turn is saved and shown as final", async () => {
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();

    soniox.partial({ stream: "them", text: "How is the" });
    soniox.partial({ stream: "them", text: "How is the project going" });
    soniox.endTurn({ stream: "them" });

    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).transcripts(),
      ).toHaveLength(1),
    );
    const updates = sentTo("listen", "listen:stt-update");
    expect(updates).toContainEqual(
      expect.objectContaining({
        speaker: "Them",
        text: "How is the",
        isPartial: true,
        isFinal: false,
      }),
    );
    expect(updates.at(-1)).toMatchObject({
      speaker: "Them",
      text: "How is the project going",
      isPartial: false,
      isFinal: true,
    });
    expect(
      w.repositories.conversations.of(sessionId).transcripts()[0],
    ).toMatchObject({
      session_id: sessionId,
      speaker: "Them",
      text: "How is the project going",
    });
    expect(w.listenService.getCurrentSessionData().conversationHistory).toEqual(
      ["them: How is the project going"],
    );
  });

  test("a microphone turn is shown, saved and kept in the history as Me", async () => {
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();

    soniox.partial({ stream: "me", text: "We ship on Friday" });
    soniox.endTurn({ stream: "me" });

    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).transcripts(),
      ).toHaveLength(1),
    );
    expect(sentTo("listen", "listen:stt-update").at(-1)).toMatchObject({
      speaker: "Me",
      text: "We ship on Friday",
      isFinal: true,
    });
    expect(
      w.repositories.conversations.of(sessionId).transcripts()[0],
    ).toMatchObject({ speaker: "Me", text: "We ship on Friday" });
    expect(w.listenService.getCurrentSessionData().conversationHistory).toEqual(
      ["me: We ship on Friday"],
    );
  });

  test("noise and very short turns are not saved", async () => {
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();

    soniox.partial({ stream: "me", text: "<noise>" });
    soniox.endTurn({ stream: "me" });
    soniox.partial({ stream: "me", text: "ok" });
    soniox.endTurn({ stream: "me" });
    soniox.partial({ stream: "them", text: "Sounds good to me" });
    soniox.endTurn({ stream: "them" });

    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).transcripts(),
      ).toHaveLength(1),
    );
    expect(
      w.repositories.conversations.of(sessionId).transcripts()[0],
    ).toMatchObject({ speaker: "Them", text: "Sounds good to me" });
    expect(sentTo("listen", "listen:stt-update")).not.toContainEqual(
      expect.objectContaining({ text: "<noise>" }),
    );
  });

  test("Soniox messages that are not JSON, or have nothing to show, are ignored", async () => {
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();

    soniox.latestOf("me").sendRaw("not json");
    soniox.latestOf("me").send({ tokens: [] });
    soniox.latestOf("me").send({ type: "unknown" });
    soniox.partial({ stream: "me", text: "Still listening here" });
    soniox.endTurn({ stream: "me" });

    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).transcripts(),
      ).toHaveLength(1),
    );
    expect(w.listenService.isListening()).toBe(true);
  });

  test("microphone audio goes to Soniox on the me stream", async () => {
    const before = await w.listenService.sendAudio({
      stream: "me",
      data: "AAAA",
      mimeType: "audio/pcm;rate=24000",
    });
    expect(before).toEqual({
      success: false,
      error: "User STT session not active",
    });

    await w.listenService.act({ action: "start" });
    const result = await w.listenService.sendAudio({
      stream: "me",
      data: "AAAA",
      mimeType: "audio/pcm;rate=24000",
    });

    expect(result).toEqual({ success: true });
    await vi.waitFor(() =>
      expect(soniox.latestOf("me").received).toContainEqual({
        kind: "audio",
        bytes: Buffer.from("AAAA", "base64"),
      }),
    );
  });

  test("system audio goes to Soniox on the them stream, and back to the Listen window", async () => {
    expect(
      await w.listenService.sendAudio({
        stream: "them",
        data: "BBBB",
        mimeType: undefined,
      }),
    ).toEqual({ success: false, error: "Them STT session not active" });
    expect(sentTo("listen", "audio:system-audio-data")).toEqual([]);

    await w.listenService.act({ action: "start" });

    const result = await w.listenService.sendAudio({
      stream: "them",
      data: "BBBB",
      mimeType: undefined,
    });

    expect(result).toEqual({ success: true });
    await vi.waitFor(() =>
      expect(soniox.latestOf("them").received).toContainEqual({
        kind: "audio",
        bytes: Buffer.from("BBBB", "base64"),
      }),
    );
    expect(sentTo("listen", "audio:system-audio-data")).toEqual([
      { data: "BBBB" },
    ]);
  });

  test.each([
    { reason: "out_of_credits", told: "out_of_credits" },
    { reason: "daily_limit", told: "daily_limit" },
    { reason: undefined, told: "daily_limit" },
  ])(
    "a lease refused with reason $reason stops listening and tells the Listen window $told",
    async ({ reason, told }) => {
      w.whisperApp.refuseLeasesWith({
        status: 429,
        body: {
          ok: false,
          code: "STT_AUDIO_QUOTA_EXCEEDED",
          reason,
          message: "Transcription stopped",
          resetAt: "2026-11-29T00:00:00.000Z",
        },
      });

      await w.listenService.act({ action: "start" });

      await vi.waitFor(() =>
        expect(sentTo("listen", "listen:transcription-stopped")).toEqual([
          told,
        ]),
      );
      expect(shown()).toEqual(both({ status: "beforeSession" }));
      expect(w.listenService.isListening()).toBe(false);
    },
  );

  test("when Soniox refuses an open stream, the same session goes on with a new lease", async () => {
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();

    soniox.latestOf("me").send({
      error_code: 503,
      error_type: "service_unavailable",
      error_message: "Please restart the request",
    });
    soniox.latestOf("me").close({ code: 1000, reason: "restart" });

    await vi.waitFor(() => expect(soniox.connections).toHaveLength(4), {
      timeout: 8_000,
    });
    await vi.waitFor(() => expect(w.listenService.isListening()).toBe(true));
    expect(currentSessionId()).toBe(sessionId);
    expect(sentTo("listen", "listen:transcription-stopped")).toEqual([]);
  }, 15_000);
});

describe("Live insights", () => {
  const analysisAnswer = JSON.stringify({
    sections: [
      { type: "insights", items: ['- Budget is "tight" this quarter'] },
      { type: "questions", items: ["Who owns the launch?"] },
      { type: "defines", items: ["OKR (objectives and key results)"] },
      { type: "searches", items: ["Search: market size 2026"] },
      { type: "unknown_kind", items: ["ignored"] },
    ],
  });

  const sayTurns = async (sessionId: SessionId, turns: string[]) => {
    for (const [index, text] of turns.entries()) {
      const stream = index % 2 === 0 ? "me" : "them";
      soniox.partial({ stream, text });
      soniox.endTurn({ stream });
      await vi.waitFor(() =>
        expect(
          w.repositories.conversations.of(sessionId).transcripts(),
        ).toHaveLength(index + 1),
      );
    }
  };

  const turns = [
    "We need to talk about the budget for the launch",
    "Yes, the budget is tight this quarter, we should plan",
    "Then let us agree on OKR targets for the team today",
  ];

  test("after enough conversation the LLM analysis is shown in the window and saved for recovery, with no session summary before Done (B10)", async () => {
    w.answer.mockResolvedValue({
      kind: "answered",
      text: analysisAnswer,
    });
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();

    await sayTurns(sessionId, turns);

    await vi.waitFor(() =>
      expect(sentTo("listen", "listen:insights")).toHaveLength(2),
    );
    const [initial, analysis] = sentTo("listen", "listen:insights");
    expect(initial).toEqual({
      summary: [],
      actions: [],
      followUps: [],
      presetId: "meetings",
    });
    expect(analysis).toMatchObject({
      summary: ["Budget is tight this quarter"],
      actions: ["❓ Who owns the launch?", "📘 Define OKR"],
      followUps: [
        "✉️ Draft a follow-up email",
        "✅ Generate action items",
        "📝 Show summary",
      ],
      presetId: "meetings",
    });

    expect(w.answer).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "listen_analysis",
        presetId: "meeting_analysis",
        role: expect.stringContaining("You are a meeting assistant."),
        previousItems: [],
        transcript: turns
          .map((text, index) => `${index % 2 === 0 ? "me" : "them"}: ${text}`)
          .join("\n"),
      }),
    );

    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).insights(),
      ).toHaveLength(1),
    );
    expect(
      w.repositories.conversations.of(sessionId).insights()[0],
    ).toMatchObject({
      session_id: sessionId,
      payload: {
        summary: ["Budget is tight this quarter"],
        actions: ["❓ Who owns the launch?", "📘 Define OKR"],
        sections: [],
      },
    });
    expect(w.repositories.conversations.of(sessionId).summary()).toBeNull();
    expect(
      w.listenService.getCurrentSessionData().conversationHistory,
    ).toHaveLength(3);
  });

  test("when the meeting summary cannot be made at Done, the latest analysis round is saved in its place before the session ends", async () => {
    w.answer.mockImplementation(async (ask) =>
      ask.kind === "summary"
        ? {
            kind: "failed",
            failure: { code: "upstream", message: "The AI service failed." },
          }
        : { kind: "answered", text: analysisAnswer },
    );
    await w.listenService.act({ action: "start" });
    const sessionId = currentSessionId();
    await sayTurns(sessionId, turns);
    await vi.waitFor(() =>
      expect(
        w.repositories.conversations.of(sessionId).insights(),
      ).toHaveLength(1),
    );

    const fail = holdAnswers(w);

    await w.listenService.act({ action: "finish" });
    expect(w.repositories.session.getById(sessionId)?.ended_at).toBeNull();
    fail();

    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );
    expect(w.repositories.conversations.of(sessionId).summary()).toMatchObject({
      model: "latest_insights",
      tldr: "Key points from the last live analysis.",
      bullet_json: JSON.stringify(["Budget is tight this quarter"]),
    });
    const actionItems = z
      .array(z.string())
      .parse(
        JSON.parse(
          w.repositories.conversations.of(sessionId).summary()?.action_json ??
            "null",
        ),
      );
    const pills = Object.values(PREFIX);
    for (const item of actionItems)
      expect(
        pills.some((prefix) => item.startsWith(prefix)),
        item,
      ).toBe(false);
    expect(w.repositories.session.getById(sessionId)?.title).toMatch(
      /^Session @ /,
    );
  });

  test("an analysis round leaves no file in the folder the app runs from", async () => {
    const appFolder = fs.mkdtempSync(path.join(os.tmpdir(), "whisper-cwd-"));
    const startFolder = process.cwd();
    process.chdir(appFolder);
    try {
      w.answer.mockResolvedValue({
        kind: "answered",
        text: analysisAnswer,
      });
      await w.listenService.act({ action: "start" });

      await sayTurns(currentSessionId(), turns);

      await vi.waitFor(() =>
        expect(sentTo("listen", "listen:insights")).toHaveLength(2),
      );
      expect(fs.readdirSync(appFolder)).toEqual([]);
    } finally {
      process.chdir(startFolder);
      fs.rmSync(appFolder, { recursive: true, force: true });
    }
  });

  test("a non-JSON analysis answer shows the default actions", async () => {
    w.answer.mockResolvedValue({
      kind: "answered",
      text: "I could not analyse this.",
    });
    await w.listenService.act({ action: "start" });

    await sayTurns(currentSessionId(), turns);

    await vi.waitFor(() =>
      expect(sentTo("listen", "listen:insights")).toHaveLength(2),
    );
    expect(sentTo("listen", "listen:insights")[1]).toMatchObject({
      summary: [],
      actions: ["✨ What should I say next?", "💬 Suggest follow-up questions"],
      followUps: [
        "✉️ Draft a follow-up email",
        "✅ Generate action items",
        "📝 Show summary",
      ],
    });
  });

  test("a sales preset sends the sales profile and its role, and maps sales sections", async () => {
    w.answer.mockResolvedValue({
      kind: "answered",
      text: JSON.stringify({
        sections: [
          { type: "opportunities", items: ["Upsell the team plan"] },
          { type: "objections", items: ["Price is too high"] },
          { type: "follow_ups", items: ["Send pricing"] },
        ],
      }),
    });
    await w.listenService.act({ action: "start" });
    w.presets.select({ presetId: "sales" });

    await sayTurns(currentSessionId(), turns);

    await vi.waitFor(() =>
      expect(sentTo("listen", "listen:insights")).toHaveLength(2),
    );
    expect(w.answer).toHaveBeenCalledWith(
      expect.objectContaining({
        presetId: "sales_analysis",
        role: expect.stringContaining("You are a real-time AI sales assistant"),
      }),
    );
    expect(sentTo("listen", "listen:insights")[1]).toMatchObject({
      summary: ["Upsell the team plan"],
      actions: [
        "❗❗ Objection: Price is too high",
        "📈 Sales Follow-Up: Send pricing",
      ],
      presetId: "sales",
    });
  });
});
