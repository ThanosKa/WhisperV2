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
import { productionSttTiming } from "@/main/listen/stt/stt-timing";
import type { InsightPayload } from "@/main/db/conversations";
import type { AudioStream } from "@/shared/audio-stream";
import type { WindowName } from "@/main/window/window-manager";
import type { ListenState } from "@/shared/ipc-channels";
import type { SessionId } from "@/shared/session-id";
import { startFakeSoniox, type FakeSoniox } from "@/tests/support/fake-soniox";
import {
  buildListen,
  closeSoniox,
  holdAnswers,
  type ListenWorld,
} from "@/tests/support/listen-setup";

let soniox: FakeSoniox;
let w: ListenWorld;

const sentTo = ({
  window,
  channel,
}: {
  window: WindowName;
  channel: string;
}): unknown[] =>
  w.windows
    .eventsTo(window)
    .filter(([sent]) => sent === channel)
    .map(([, payload]) => payload);

const shown = () => ({
  header: sentTo({ window: "header", channel: "listen:state-changed" }).at(-1),
  listen: sentTo({ window: "listen", channel: "listen:state-changed" }).at(-1),
});

const both = (state: ListenState) => ({ header: state, listen: state });

const insight = ({
  summary,
  actions = [],
}: {
  summary: string[];
  actions?: string[];
}): InsightPayload => ({ summary, actions, followUps: [], sections: [] });

const leaveSessionOpen = ({
  userId = "user-1",
  transcripts = [
    { stream: "me", text: "Before the crash we discussed hiring" },
    { stream: "them", text: "And the new office" },
  ],
  insights = [
    insight({ summary: ["Hiring plan"], actions: ["❓ When do we hire?"] }),
  ],
}: {
  userId?: string;
  transcripts?: { stream: AudioStream; text: string }[];
  insights?: InsightPayload[];
} = {}): SessionId => {
  const sessionId = w.repositories.session.create({ userId, type: "listen" });
  if (!sessionId) throw new Error("No session created");
  transcripts.forEach(({ stream, text }) =>
    w.repositories.conversations.record.transcript({
      sessionId,
      stream,
      text,
    }),
  );
  insights.forEach((payload, index) =>
    w.repositories.conversations.record.insights({
      sessionId,
      analysisRound: index + 1,
      payload,
    }),
  );
  return sessionId;
};

const restartApp = async () => {
  await closeSoniox({ soniox, listenService: w.listenService });
  w.windows.reset();
  w.listenService = w.restart();
};

const say = async ({
  sessionId,
  text,
  count,
}: {
  sessionId: SessionId;
  text: string;
  count: number;
}) => {
  soniox.partial({ stream: "me", text });
  soniox.endTurn({ stream: "me" });
  await vi.waitFor(() =>
    expect(
      w.repositories.conversations.of(sessionId).transcripts(),
    ).toHaveLength(count),
  );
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
  vi.useRealTimers();
  await closeSoniox({ soniox, listenService: w.listenService });
  w.closeDatabase();
});

describe("finding a session left open", () => {
  test("the header is told about it at startup, with its title", async () => {
    const sessionId = leaveSessionOpen();
    w.repositories.session.updateTitle({ id: sessionId, title: "Hiring sync" });

    await w.listenService.bootstrapRecovery();

    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toEqual([
      { id: sessionId, title: "Hiring sync", started_at: expect.any(Number) },
    ]);
    expect(w.listenService.getStrandedSessionInfo()).toEqual({
      id: sessionId,
      title: "Hiring sync",
      started_at: expect.any(Number),
    });
  });

  test("a session with no title is offered as Untitled Session", async () => {
    const sessionId = leaveSessionOpen();
    w.repositories.session.updateTitle({ id: sessionId, title: "" });

    await w.listenService.bootstrapRecovery();

    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toEqual([
      {
        id: sessionId,
        title: "Untitled Session",
        started_at: expect.any(Number),
      },
    ]);
    expect(w.listenService.getStrandedSessionInfo()).toEqual({
      id: sessionId,
      title: "Untitled Session",
      started_at: expect.any(Number),
    });
  });

  test("a session the user ended with Done is not offered at the next start", async () => {
    await w.listenService.act({ action: "start" });
    const { sessionId } = w.listenService.getCurrentSessionData();
    if (!sessionId) throw new Error("No listen session");
    await say({ sessionId, text: "A meeting that ended normally", count: 1 });
    await w.listenService.act({ action: "finish" });

    await restartApp();
    await w.listenService.bootstrapRecovery();

    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toEqual([]);
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
  });

  test("a session the app quit during is offered at the next start", async () => {
    await w.listenService.act({ action: "start" });
    const { sessionId } = w.listenService.getCurrentSessionData();
    if (!sessionId) throw new Error("No listen session");
    await say({
      sessionId,
      text: "We were talking when the app quit",
      count: 1,
    });

    await restartApp();
    await w.listenService.bootstrapRecovery();

    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: sessionId,
    });
  });

  test("a session left open with nothing said is not offered, and ends at its start", async () => {
    const sessionId = leaveSessionOpen({ transcripts: [], insights: [] });

    await w.listenService.bootstrapRecovery();

    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toEqual([]);
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
    const row = w.repositories.session.getById(sessionId);
    expect(row?.ended_at).toBe(row?.started_at);
  });

  test("nothing is offered while signed out", async () => {
    leaveSessionOpen();
    w.user.current = { kind: "signedOut" };

    await w.listenService.bootstrapRecovery();

    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toEqual([]);
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
  });

  test("another user's open session is not offered, and stays open", async () => {
    const sessionId = leaveSessionOpen({ userId: "someone-else" });

    await w.listenService.bootstrapRecovery();

    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
    expect(w.repositories.session.getById(sessionId)?.ended_at).toBeNull();
  });

  test("of several open sessions, the latest is offered and the older ones end at their last line", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
    const older = leaveSessionOpen({
      transcripts: [{ stream: "me", text: "Yesterday" }],
    });
    vi.setSystemTime(new Date("2026-11-28T10:00:00Z"));
    const latest = leaveSessionOpen({
      transcripts: [{ stream: "me", text: "Today" }],
    });
    vi.useRealTimers();

    await w.listenService.bootstrapRecovery();

    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: latest,
    });
    expect(w.repositories.session.getById(older)?.ended_at).toBe(
      Date.parse("2026-11-27T10:00:00Z") / 1000,
    );
    expect(w.repositories.session.getById(latest)?.ended_at).toBeNull();
  });

  test("a database error while looking offers nothing and does not throw", async () => {
    leaveSessionOpen();
    w.closeDatabase();

    await expect(w.listenService.bootstrapRecovery()).resolves.toBeUndefined();

    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
  });

  test("Listen is blocked, and the header told again, until the user decides", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    await w.listenService.act({ action: "start" });

    expect(shown()).toEqual(both({ status: "beforeSession" }));
    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toHaveLength(2);
    expect(soniox.connections).toHaveLength(0);
    expect(w.listenService.getCurrentSessionData().sessionId).toBeNull();
    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: sessionId,
    });
  });
});

describe("resume", () => {
  test("sends the windows these events, in this order, the analysis rounds oldest first so the latest shows (B05)", async () => {
    const sessionId = leaveSessionOpen({
      insights: [
        insight({ summary: ["Hiring plan"], actions: ["❓ When do we hire?"] }),
        {
          summary: ["Hiring plan", "Office move"],
          actions: [],
          followUps: ["📝 Show summary"],
          sections: [],
        },
      ],
    });
    await w.listenService.bootstrapRecovery();
    w.windows.reset();

    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });
    await vi.waitFor(() =>
      expect(
        sentTo({ window: "listen", channel: "listen:force-height-recalc" }),
      ).toHaveLength(1),
    );

    const me = { speaker: "Me", text: "Before the crash we discussed hiring" };
    const them = { speaker: "Them", text: "And the new office" };
    expect(w.windows.requests).toEqual([
      {
        method: "send",
        window: "listen",
        channel: "listen:stt-update",
        args: [{ ...me, isFinal: true, isPartial: false }],
      },
      {
        method: "send",
        window: "listen",
        channel: "listen:stt-update",
        args: [{ ...them, isFinal: true, isPartial: false }],
      },
      {
        method: "send",
        window: "listen",
        channel: "listen:sync-conversation-history",
        args: [{ lines: 2 }],
      },
      {
        method: "send",
        window: "listen",
        channel: "listen:insights",
        args: [
          {
            summary: ["Hiring plan"],
            actions: ["❓ When do we hire?"],
            followUps: [],
            sections: [],
            presetId: "meetings",
          },
        ],
      },
      {
        method: "send",
        window: "listen",
        channel: "listen:insights",
        args: [
          {
            summary: ["Hiring plan", "Office move"],
            actions: [],
            followUps: ["📝 Show summary"],
            sections: [],
            presetId: "meetings",
          },
        ],
      },
      {
        method: "send",
        window: "listen",
        channel: "listen:change-capture-state",
        args: [{ status: "start" }],
      },
      { method: "setVisibility", window: "listen", visible: true },
      {
        method: "send",
        window: "listen",
        channel: "listen:state-changed",
        args: [{ status: "inSession", resumed: true }],
      },
      {
        method: "send",
        window: "header",
        channel: "listen:state-changed",
        args: [{ status: "inSession", resumed: true }],
      },
      {
        method: "send",
        window: "listen",
        channel: "listen:force-height-recalc",
        args: [],
      },
    ]);
  });

  test("continues the same session: its transcript, its latest analysis, and Soniox", async () => {
    const sessionId = leaveSessionOpen({
      insights: [
        insight({ summary: ["Old"] }),
        insight({ summary: ["Latest"], actions: ["❓ Who hires?"] }),
      ],
    });
    await w.listenService.bootstrapRecovery();

    const result = await w.listenService.handleRecoveryAction({
      action: "resume",
      sessionId,
    });

    expect(result).toEqual({ success: true });
    expect(w.listenService.getCurrentSessionData()).toMatchObject({
      sessionId,
      conversationHistory: [
        "me: Before the crash we discussed hiring",
        "them: And the new office",
      ],
    });
    expect(
      sentTo({ window: "listen", channel: "listen:insights" }).at(-1),
    ).toMatchObject({ summary: ["Latest"], actions: ["❓ Who hires?"] });
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
    expect(w.listenService.isListening()).toBe(true);
    await vi.waitFor(() =>
      expect(soniox.latestOf("me").received[0]).toMatchObject({
        kind: "config",
      }),
    );
  });

  test("what is said next is saved in the resumed session", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    await say({ sessionId, text: "Picking up where we left off", count: 3 });

    expect(
      w.repositories.conversations.of(sessionId).transcripts().at(-1),
    ).toMatchObject({ speaker: "Me", text: "Picking up where we left off" });
    expect(
      w.listenService.getCurrentSessionData().conversationHistory.at(-1),
    ).toBe("me: Picking up where we left off");
  });

  test("a short answer is part of the conversation before the restart as well as after it", async () => {
    await w.listenService.act({ action: "start" });
    const heard = () => w.listenService.getCurrentSessionData();
    const { sessionId } = heard();
    if (sessionId === null) throw new Error("no Listen session is open");
    await say({ sessionId, text: "I can ship it on Friday", count: 1 });
    await say({ sessionId, text: "Yes.", count: 2 });
    const beforeRestart = heard().conversationHistory;

    await restartApp();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    expect(beforeRestart).toEqual(["me: I can ship it on Friday", "me: Yes."]);
    expect(heard().conversationHistory).toEqual(beforeRestart);
  });

  test("shows every saved line of a long session, in order", async () => {
    const transcripts = Array.from({ length: 150 }, (_, index) => ({
      stream: index % 2 === 0 ? ("me" as const) : ("them" as const),
      text: `Message ${index + 1}`,
    }));
    const sessionId = leaveSessionOpen({ transcripts, insights: [] });
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    expect(sentTo({ window: "listen", channel: "listen:stt-update" })).toEqual(
      transcripts.map(({ stream, text }) => ({
        speaker: stream === "me" ? "Me" : "Them",
        text,
        isFinal: true,
        isPartial: false,
      })),
    );
    expect(sentTo({ window: "listen", channel: "listen:insights" })).toEqual(
      [],
    );
  });

  test("shows the analysis rounds with the preset in use", async () => {
    w.presets.select({ presetId: "sales" });
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    expect(sentTo({ window: "listen", channel: "listen:insights" })).toEqual([
      {
        ...insight({
          summary: ["Hiring plan"],
          actions: ["❓ When do we hire?"],
        }),
        presetId: "sales",
      },
    ]);
  });

  test("shows the Reply saved with the latest analysis round", async () => {
    const reply = "We can start the new office in March.";
    const sessionId = leaveSessionOpen({
      insights: [
        insight({ summary: ["Hiring plan"] }),
        { ...insight({ summary: ["New office"] }), reply },
      ],
    });
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    expect(
      sentTo({ window: "listen", channel: "listen:insights" }).at(-1),
    ).toMatchObject({ summary: ["New office"], reply });
  });

  test("with the Listen window closed, it still resumes and sends that window nothing", async () => {
    w.windows.close("listen");
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    const result = await w.listenService.handleRecoveryAction({
      action: "resume",
      sessionId,
    });

    expect(result).toEqual({ success: true });
    expect(shown()).toEqual({
      header: { status: "inSession", resumed: true },
      listen: undefined,
    });
    expect(w.windows.eventsTo("listen")).toEqual([]);
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
  });

  test("when no lease can be had, it reports the failure and leaves the header before the session", async () => {
    w.whisperApp.refuseLeasesWith({ status: 503, body: {} });
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    const result = await w.listenService.handleRecoveryAction({
      action: "resume",
      sessionId,
    });

    expect(result).toEqual({
      success: false,
      error: "STT resume failed after retries",
    });
    expect(soniox.connections).toHaveLength(0);
    expect(
      sentTo({ window: "header", channel: "listen:state-changed" }),
    ).toEqual([{ status: "beforeSession" }]);
  });
});

describe("crashing again", () => {
  test("after a resume, the next start offers the whole session, old and new lines and rounds", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });
    await say({ sessionId, text: "Said after the first crash", count: 3 });
    w.repositories.conversations.record.insights({
      sessionId,
      analysisRound: 2,
      payload: insight({ summary: ["After the first crash"] }),
    });

    await restartApp();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    expect(sentTo({ window: "listen", channel: "listen:stt-update" })).toEqual([
      {
        speaker: "Me",
        text: "Before the crash we discussed hiring",
        isFinal: true,
        isPartial: false,
      },
      {
        speaker: "Them",
        text: "And the new office",
        isFinal: true,
        isPartial: false,
      },
      {
        speaker: "Me",
        text: "Said after the first crash",
        isFinal: true,
        isPartial: false,
      },
    ]);
    expect(sentTo({ window: "listen", channel: "listen:insights" })).toEqual([
      {
        ...insight({
          summary: ["Hiring plan"],
          actions: ["❓ When do we hire?"],
        }),
        presetId: "meetings",
      },
      {
        ...insight({ summary: ["After the first crash"] }),
        presetId: "meetings",
      },
    ]);
    expect(w.listenService.getCurrentSessionData().sessionId).toBe(sessionId);
  });

  test("a crash right after a resume offers the same session again", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    await restartApp();
    await w.listenService.bootstrapRecovery();

    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: sessionId,
    });
    await expect(
      w.listenService.handleRecoveryAction({ action: "resume", sessionId }),
    ).resolves.toEqual({ success: true });
  });
});

describe("finalize", () => {
  test("frees Listen at once, then ends the session and saves its summary in the background", async () => {
    w.answer.mockResolvedValue({
      kind: "answered",
      text: '{"title":"Hiring sync","summary":"Hiring and office."}',
    });
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    const result = await w.listenService.handleRecoveryAction({
      action: "finalize",
      sessionId,
    });

    expect(result).toEqual({ success: true });
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );
    expect(w.repositories.session.getById(sessionId)?.title).toBe(
      "Hiring sync",
    );
    expect(w.repositories.conversations.of(sessionId).summary()).toMatchObject({
      tldr: "Hiring and office.",
      model: "comprehensive_summary",
    });
    expect(w.answer).toHaveBeenCalledWith({
      kind: "summary",
      presetId: "comprehensive_summary",
      personalization: "",
      transcript:
        "Me: Before the crash we discussed hiring\nThem: And the new office",
    });
  });

  test("a session finalized a day after the crash ends at its last line, not at the finalize", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
    const sessionId = leaveSessionOpen();
    vi.setSystemTime(new Date("2026-11-28T10:00:00Z"));
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({
      action: "finalize",
      sessionId,
    });

    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toBe(
        Date.parse("2026-11-27T10:00:00Z") / 1000,
      ),
    );
  });

  test("a Done on a live recording still ends the session when Done is pressed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-28T10:00:00Z"));
    await w.listenService.act({ action: "start" });
    const { sessionId } = w.listenService.getCurrentSessionData();
    if (!sessionId) throw new Error("No listen session");
    await say({ sessionId, text: "One last point", count: 1 });
    vi.setSystemTime(new Date("2026-11-28T10:30:00Z"));

    await w.listenService.act({ action: "finish" });

    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toBe(
        Date.parse("2026-11-28T10:30:00Z") / 1000,
      ),
    );
  });

  test("ends the session even when the summary cannot be made", async () => {
    w.answer.mockResolvedValue({
      kind: "failed",
      failure: {
        code: "upstream",
        message: "The AI service failed. Try again.",
      },
    });
    const sessionId = leaveSessionOpen({ insights: [] });
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({
      action: "finalize",
      sessionId,
    });

    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );
    expect(w.repositories.conversations.of(sessionId).summary()).toBeNull();
  });

  test("Listen then starts a new session, and the next start offers nothing", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({
      action: "finalize",
      sessionId,
    });
    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );

    await w.listenService.act({ action: "start" });

    expect(shown()).toEqual(both({ status: "inSession", resumed: false }));
    expect(w.listenService.getCurrentSessionData().sessionId).not.toBe(
      sessionId,
    );
  });
});

describe("quitting while work is still running", () => {
  const QUIT_WAIT_MS = productionSttTiming.finishTimeoutMs;

  test("a session whose Done summary is cut off at quit is offered at the next start", async () => {
    holdAnswers(w);
    await w.listenService.act({ action: "start" });
    const { sessionId } = w.listenService.getCurrentSessionData();
    if (!sessionId) throw new Error("No listen session");
    await say({ sessionId, text: "We decided before the app quit", count: 1 });
    await w.listenService.act({ action: "finish" });

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const quitting = w.listenService.stopAudioCapture();
    await vi.advanceTimersByTimeAsync(QUIT_WAIT_MS);
    await quitting;
    vi.useRealTimers();
    w.windows.reset();
    w.listenService = w.restart();
    await w.listenService.bootstrapRecovery();

    expect(w.repositories.conversations.of(sessionId).summary()).toBeNull();
    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: sessionId,
    });
  });

  test("quit waits at most 5 s in total for closing streams and a summary together", async () => {
    const answer = holdAnswers(w);
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({
      action: "finalize",
      sessionId,
    });
    await w.listenService.act({ action: "start" });
    const held = [soniox.latestOf("me"), soniox.latestOf("them")];
    held.forEach((connection) => connection.holdIncoming());

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let quit = false;
    const quitting = w.listenService.stopAudioCapture().then(() => {
      quit = true;
    });
    await vi.advanceTimersByTimeAsync(QUIT_WAIT_MS - 1);
    expect(quit).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(quit).toBe(true);

    vi.useRealTimers();
    held.forEach((connection) => connection.releaseIncoming());
    answer();
    await quitting;
  });

  test("Listen while a stranded session's summary is being written starts a new session", async () => {
    const answer = holdAnswers(w);
    const strandedId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({
      action: "finalize",
      sessionId: strandedId,
    });

    await w.listenService.act({ action: "start" });
    const { sessionId } = w.listenService.getCurrentSessionData();
    answer();

    expect(shown()).toEqual(both({ status: "inSession", resumed: false }));
    expect(sessionId).not.toBe(strandedId);
    await vi.waitFor(() =>
      expect(w.repositories.session.getById(strandedId)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );
    if (!sessionId) throw new Error("No listen session");
    expect(w.repositories.session.getById(sessionId)?.ended_at).toBeNull();
  });
});

test("an action for another session is refused, and the stranded session kept", async () => {
  const sessionId = leaveSessionOpen();
  await w.listenService.bootstrapRecovery();

  const result = await w.listenService.handleRecoveryAction({
    action: "finalize",
    sessionId: "other-session",
  });

  expect(result).toEqual({ success: false, error: "Session mismatch" });
  expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
    id: sessionId,
  });
});

describe("the Preset after a restart", () => {
  const PERSONALIZATION = "We sell to dental clinics.";

  const personalize = ({ id, text }: { id: string; text: string }) =>
    w.repositories.preset.update({
      id,
      changes: { append_text: text },
      userId: "user-1",
    });

  const requestsOf = (kind: "listen_analysis" | "summary") =>
    w.answer.mock.calls
      .map(([request]) => request)
      .filter((request) => request.kind === kind);

  const sayOneRound = async ({
    sessionId,
    savedLines,
    round,
  }: {
    sessionId: SessionId;
    savedLines: number;
    round: number;
  }) => {
    for (const index of [1, 2, 3])
      await say({
        sessionId,
        text: `Round ${round}, point ${index} about the price of the offer`,
        count: savedLines + index,
      });
    await vi.waitFor(() =>
      expect(requestsOf("listen_analysis")).toHaveLength(round),
    );
    return requestsOf("listen_analysis").at(-1);
  };

  const resumeAfterRestart = async () => {
    const sessionId = leaveSessionOpen();
    await restartApp();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });
    return sessionId;
  };

  beforeEach(() => {
    personalize({ id: "sales", text: PERSONALIZATION });
    w.presets.select({ presetId: "sales" });
  });

  test("a resumed session shows its saved rounds with the stored Preset", async () => {
    await resumeAfterRestart();

    expect(
      sentTo({ window: "listen", channel: "listen:insights" }).at(-1),
    ).toMatchObject({ summary: ["Hiring plan"], presetId: "sales" });
  });

  test("a resumed session is analysed with the stored Preset, its role and its Personalization", async () => {
    const sessionId = await resumeAfterRestart();

    const request = await sayOneRound({ sessionId, savedLines: 2, round: 1 });

    expect(request).toMatchObject({
      presetId: "sales_analysis",
      role: expect.stringMatching(/sales.*We sell to dental clinics\.$/is),
    });
  });

  test("Done on a resumed session writes the Session summary with the Personalization", async () => {
    await resumeAfterRestart();

    await w.listenService.act({ action: "finish" });

    await vi.waitFor(() => expect(requestsOf("summary")).toHaveLength(1));
    expect(requestsOf("summary")[0]).toMatchObject({
      personalization: PERSONALIZATION,
    });
  });

  test("finalize writes the Session summary with the Personalization", async () => {
    const sessionId = leaveSessionOpen();
    await restartApp();
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({
      action: "finalize",
      sessionId,
    });

    await vi.waitFor(() => expect(requestsOf("summary")).toHaveLength(1));
    expect(requestsOf("summary")[0]).toMatchObject({
      personalization: PERSONALIZATION,
    });
  });
});

describe("the Preset during a meeting", () => {
  test("a Preset chosen mid-meeting is used by the next round and by the Session summary", async () => {
    w.repositories.preset.update({
      id: "recruiting",
      changes: { append_text: "We hire nurses." },
      userId: "user-1",
    });
    w.presets.select({ presetId: "sales" });
    await w.listenService.act({ action: "start" });
    const { sessionId } = w.listenService.getCurrentSessionData();
    if (!sessionId) throw new Error("No listen session");

    w.presets.select({ presetId: "recruiting" });
    for (const index of [1, 2, 3])
      await say({
        sessionId,
        text: `Point ${index} about the open position in the clinic`,
        count: index,
      });
    await vi.waitFor(() => expect(w.answer).toHaveBeenCalledTimes(1));
    await w.listenService.act({ action: "finish" });
    await vi.waitFor(() => expect(w.answer).toHaveBeenCalledTimes(2));

    expect(w.answer.mock.calls.map(([request]) => request)).toEqual([
      expect.objectContaining({
        kind: "listen_analysis",
        presetId: "recruiting_analysis",
        role: expect.stringMatching(/We hire nurses\.$/),
      }),
      expect.objectContaining({
        kind: "summary",
        personalization: "We hire nurses.",
      }),
    ]);
  });

  test("Personalization edited mid-meeting reaches the next round", async () => {
    w.presets.select({ presetId: "sales" });
    await w.listenService.act({ action: "start" });
    const { sessionId } = w.listenService.getCurrentSessionData();
    if (!sessionId) throw new Error("No listen session");

    w.repositories.preset.update({
      id: "sales",
      changes: { append_text: "Offer the yearly plan." },
      userId: "user-1",
    });
    for (const index of [1, 2, 3])
      await say({
        sessionId,
        text: `Point ${index} about the price of the offer`,
        count: index,
      });
    await vi.waitFor(() => expect(w.answer).toHaveBeenCalledTimes(1));

    expect(w.answer).toHaveBeenCalledWith(
      expect.objectContaining({
        role: expect.stringMatching(/Offer the yearly plan\.$/),
      }),
    );
  });
});
