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
import type { WindowName } from "../../../src/main/window/window-manager";
import { startFakeRelay, type FakeRelay } from "../../support/fake-relay";
import {
  buildListen,
  closeListenDatabase,
  closeRelay,
  signedIn,
  type ListenWorld,
} from "../../support/listen-setup";

// Listen end to end in main, through the Listen service's public methods: the real Listen, STT and
// summary services on an in-memory SQLite database and a local fake of the STT relay (listenSetup).

let relay: FakeRelay;
let w: ListenWorld;

const sentTo = (window: WindowName, channel: string): unknown[] =>
  w.windows
    .eventsTo(window)
    .filter(([sent]) => sent === channel)
    .map(([, payload]) => payload);

// The app's socket reports its close a moment after the relay sees it.
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

const lastResult = () => sentTo("header", "listen:changeSessionResult").at(-1);

const currentSessionId = (): string => {
  const { sessionId } = w.listenService.getCurrentSessionData();
  if (typeof sessionId !== "string") throw new Error("No listen session");
  return sessionId;
};

beforeAll(async () => {
  relay = await startFakeRelay();
});

afterAll(async () => {
  await relay.stop();
});

beforeEach(() => {
  relay.connections.length = 0;
  relay.onOpen = (connection) =>
    connection.send({
      type: "CONNECTED",
      provider: "soniox",
      sessionId: "relay-session",
    });
  w = buildListen({ relayUrl: relay.url });
});

afterEach(async () => {
  await closeRelay({ relay, listenService: w.listenService });
  closeListenDatabase();
});

describe("Listen button", () => {
  test("Listen opens the relay, starts a listen session and tells both windows", async () => {
    await w.listenService.handleListenRequest("Listen");

    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });
    expect(sentTo("listen", "change-listen-capture-state")).toContainEqual({
      status: "start",
    });
    expect(sentTo("listen", "session-state-changed")).toContainEqual({
      isActive: true,
      mode: "start",
    });
    expect(w.windows.requests).toContainEqual({
      method: "setVisibility",
      window: "listen",
      visible: true,
    });

    const connection = relay.latest();
    expect(connection.headers["x-session-uuid"]).toBe("desktop-session-uuid");
    expect(connection.received[0]).toMatchObject({
      type: "OPEN",
      streams: ["me", "them"],
    });

    const session = w.repositories.session.getById(currentSessionId());
    expect(session).toMatchObject({
      uid: "user-1",
      session_type: "listen",
      ended_at: null,
    });
    expect(w.listenService.isSessionActive()).toBe(true);
  });

  test("Stop pauses capture and keeps the relay; Resume restarts capture", async () => {
    await w.listenService.handleListenRequest("Listen");

    await w.listenService.handleListenRequest("Stop");
    expect(lastResult()).toEqual({ success: true, nextStatus: "paused" });
    expect(sentTo("listen", "session-state-changed")).toContainEqual({
      isActive: false,
      mode: "pause",
    });
    expect(w.listenService.isSessionActive()).toBe(true);

    await w.listenService.handleListenRequest("Resume");
    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });
    expect(sentTo("listen", "session-state-changed")).toContainEqual({
      isActive: true,
      mode: "resume",
    });
  });

  test("Listen during an active session reopens the window without a new relay connection", async () => {
    await w.listenService.handleListenRequest("Listen");
    const sessionId = w.listenService.getCurrentSessionData().sessionId;

    await w.listenService.handleListenRequest("Listen");

    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });
    expect(relay.connections).toHaveLength(1);
    expect(w.listenService.getCurrentSessionData().sessionId).toBe(sessionId);
  });

  test("Done closes the relay, ends the session and saves the meeting summary from the LLM", async () => {
    w.chat.mockResolvedValue({
      content:
        '```json\n{"title":"Quarterly planning","summary":"We planned Q3.","key_topics":["budget"],"action_items":["Send deck"]}\n```',
    });
    await w.listenService.handleListenRequest("Listen");
    const sessionId = currentSessionId();
    relay.latest().send({
      type: "PARTIAL",
      stream: "me",
      text: "Let us plan the third quarter",
    });
    relay.latest().send({ type: "TURN_COMPLETE", stream: "me" });
    await vi.waitFor(() =>
      expect(
        w.repositories.stt.getAllTranscriptsBySessionId(sessionId),
      ).toHaveLength(1),
    );
    const connection = relay.latest();

    await w.listenService.handleListenRequest("Done");

    expect(lastResult()).toEqual({
      success: true,
      nextStatus: "beforeSession",
    });
    expect(sentTo("listen", "session-state-changed")).toContainEqual({
      isActive: false,
      mode: "end",
    });
    await vi.waitFor(() =>
      expect(connection.received.map((message) => message.type)).toContain(
        "CLOSE",
      ),
    );
    expect(w.listenService.isSessionActive()).toBe(false);
    expect(w.listenService.getConversationHistory()).toEqual([]);
    expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
      expect.any(Number),
    );

    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.title).toBe(
        "Quarterly planning",
      ),
    );
    expect(w.chat).toHaveBeenCalledWith({
      profile: "comprehensive_summary",
      userContent: "",
      context: { transcript: "Me: Let us plan the third quarter" },
    });
    expect(
      w.repositories.summary.getSummaryBySessionId(sessionId),
    ).toMatchObject({
      tldr: "We planned Q3.",
      bullet_json: '["budget"]',
      action_json: '["Send deck"]',
      model: "comprehensive_summary",
    });
  });

  test("Done saves a fallback summary when the LLM answer is not JSON", async () => {
    w.chat.mockResolvedValue({ content: "Sorry, I cannot help with that." });
    await w.listenService.handleListenRequest("Listen");
    const sessionId = currentSessionId();
    relay
      .latest()
      .send({ type: "PARTIAL", stream: "them", text: "Hello there everyone" });
    relay.latest().send({ type: "TURN_COMPLETE", stream: "them" });
    await vi.waitFor(() =>
      expect(
        w.repositories.stt.getAllTranscriptsBySessionId(sessionId),
      ).toHaveLength(1),
    );

    await w.listenService.handleListenRequest("Done");

    await vi.waitFor(() =>
      expect(
        w.repositories.summary.getSummaryBySessionId(sessionId),
      ).not.toBeNull(),
    );
    expect(
      w.repositories.summary.getSummaryBySessionId(sessionId),
    ).toMatchObject({
      tldr: "Meeting transcript analysis completed. 1 conversation turns recorded.",
      text: "Sorry, I cannot help with that.",
      bullet_json: '["Meeting recorded"]',
      action_json: "[]",
    });
  });

  test("an unknown button text is rejected and reported to the header", async () => {
    await expect(w.listenService.handleListenRequest("Pause")).rejects.toThrow(
      "unknown listenButtonText: Pause",
    );
    expect(lastResult()).toEqual({ success: false });
  });
});

describe("Starting a session", () => {
  test("retries the relay after an error and starts once it connects", async () => {
    let attempts = 0;
    relay.onOpen = (connection) => {
      attempts += 1;
      if (attempts === 1)
        connection.send({
          type: "ERROR",
          code: "UPSTREAM_UNAVAILABLE",
          message: "Soniox down",
        });
      else connection.send({ type: "CONNECTED" });
    };

    await w.listenService.handleListenRequest("Listen");

    expect(attempts).toBe(2);
    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });
    expect(sentTo("listen", "change-listen-capture-state")).toContainEqual({
      status: "start",
    });
  });

  test("fails without a signed-in desktop session and leaves the header before the session", async () => {
    w.user.current = { kind: "signedOut" };
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      const request = w.listenService.handleListenRequest("Listen");
      await vi.runAllTimersAsync();
      await request;
    } finally {
      vi.useRealTimers();
      w.user.current = signedIn;
    }

    expect(lastResult()).toEqual({
      success: false,
      nextStatus: "beforeSession",
    });
    expect(sentTo("listen", "change-listen-capture-state")).not.toContainEqual({
      status: "start",
    });
    expect(relay.connections).toHaveLength(0);
  });
});

describe("Restarting fast", () => {
  test("a quick Done then Listen keeps the new session when the old socket closes late", async () => {
    await w.listenService.handleListenRequest("Listen");
    const old = relay.latest();
    old.holdIncoming();

    await w.listenService.handleListenRequest("Done");
    await w.listenService.handleListenRequest("Listen");
    const fresh = relay.latest();
    expect(fresh).not.toBe(old);
    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });

    old.releaseIncoming();
    await old.closed;
    await settle();

    expect(w.listenService.isSessionActive()).toBe(true);
    expect(
      await w.listenService.handleSendMicAudioContent({
        data: "CCCC",
        mimeType: undefined,
      }),
    ).toEqual({ success: true });
    await vi.waitFor(() =>
      expect(fresh.received).toContainEqual(
        expect.objectContaining({ type: "AUDIO", stream: "me", data: "CCCC" }),
      ),
    );
  });

  test("a relay retry keeps the new connection when the failed socket closes late", async () => {
    let attempts = 0;
    relay.onOpen = (connection) => {
      attempts += 1;
      if (attempts > 1) {
        connection.send({ type: "CONNECTED" });
        return;
      }
      connection.send({
        type: "ERROR",
        code: "UPSTREAM_UNAVAILABLE",
        message: "Soniox down",
      });
      connection.holdIncoming();
    };

    await w.listenService.handleListenRequest("Listen");
    const [failed, fresh] = relay.connections;
    if (!failed || !fresh) throw new Error("Expected two relay connections");
    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });

    failed.releaseIncoming();
    await failed.closed;
    await settle();

    expect(w.listenService.isSessionActive()).toBe(true);
    expect(
      await w.listenService.handleSendMicAudioContent({
        data: "DDDD",
        mimeType: undefined,
      }),
    ).toEqual({ success: true });
    await vi.waitFor(() =>
      expect(fresh.received).toContainEqual(
        expect.objectContaining({ type: "AUDIO", stream: "me", data: "DDDD" }),
      ),
    );
  });
});

describe("Live transcription", () => {
  test("relay partials go to the window, and a completed turn is saved and shown as final", async () => {
    await w.listenService.handleListenRequest("Listen");
    const sessionId = currentSessionId();

    relay
      .latest()
      .send({ type: "PARTIAL", stream: "them", text: "How is the" });
    relay.latest().send({
      type: "PARTIAL",
      stream: "them",
      text: "How is the project going",
    });
    relay.latest().send({ type: "TURN_COMPLETE", stream: "them" });

    await vi.waitFor(() =>
      expect(
        w.repositories.stt.getAllTranscriptsBySessionId(sessionId),
      ).toHaveLength(1),
    );
    const updates = sentTo("listen", "stt-update");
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
      w.repositories.stt.getAllTranscriptsBySessionId(sessionId)[0],
    ).toMatchObject({
      session_id: sessionId,
      speaker: "Them",
      text: "How is the project going",
    });
    expect(w.listenService.getConversationHistory()).toEqual([
      "them: How is the project going",
    ]);
  });

  test("noise and very short turns are not saved", async () => {
    await w.listenService.handleListenRequest("Listen");
    const sessionId = currentSessionId();

    relay.latest().send({ type: "PARTIAL", stream: "me", text: "<noise>" });
    relay.latest().send({ type: "TURN_COMPLETE", stream: "me" });
    relay.latest().send({ type: "PARTIAL", stream: "me", text: "ok" });
    relay.latest().send({ type: "TURN_COMPLETE", stream: "me" });
    relay
      .latest()
      .send({ type: "PARTIAL", stream: "them", text: "Sounds good to me" });
    relay.latest().send({ type: "TURN_COMPLETE", stream: "them" });

    await vi.waitFor(() =>
      expect(
        w.repositories.stt.getAllTranscriptsBySessionId(sessionId),
      ).toHaveLength(1),
    );
    expect(
      w.repositories.stt.getAllTranscriptsBySessionId(sessionId)[0],
    ).toMatchObject({ speaker: "Them", text: "Sounds good to me" });
    expect(sentTo("listen", "stt-update")).not.toContainEqual(
      expect.objectContaining({ text: "<noise>" }),
    );
  });

  test("relay messages that are not JSON, or events Listen does not use, are ignored", async () => {
    await w.listenService.handleListenRequest("Listen");
    const sessionId = currentSessionId();

    relay.latest().sendRaw("not json");
    relay.latest().send({ type: "QUOTA", quotaStatus: { remaining: 10 } });
    relay.latest().send({
      type: "USAGE",
      stream: "me",
      promptTokens: 3,
      candidateTokens: 4,
    });
    relay
      .latest()
      .send({ type: "PARTIAL", stream: "me", text: "Still listening here" });
    relay.latest().send({ type: "TURN_COMPLETE", stream: "me" });

    await vi.waitFor(() =>
      expect(
        w.repositories.stt.getAllTranscriptsBySessionId(sessionId),
      ).toHaveLength(1),
    );
    expect(w.listenService.isSessionActive()).toBe(true);
  });

  test("microphone audio goes to the relay on the me stream", async () => {
    const before = await w.listenService.handleSendMicAudioContent({
      data: "AAAA",
      mimeType: "audio/pcm;rate=24000",
    });
    expect(before).toEqual({
      success: false,
      error: "User STT session not active",
    });

    await w.listenService.handleListenRequest("Listen");
    const result = await w.listenService.handleSendMicAudioContent({
      data: "AAAA",
      mimeType: "audio/pcm;rate=24000",
    });

    expect(result).toEqual({ success: true });
    await vi.waitFor(() =>
      expect(relay.latest().received).toContainEqual(
        expect.objectContaining({
          type: "AUDIO",
          stream: "me",
          data: "AAAA",
          mimeType: "audio/pcm;rate=24000",
          sessionId: expect.any(String),
        }),
      ),
    );
  });

  test("system audio goes to the relay on the them stream, and back to the Listen window", async () => {
    await expect(
      w.listenService.handleSendSystemAudioContent({
        data: "BBBB",
        mimeType: undefined,
      }),
    ).rejects.toThrow("Them STT session not active");
    expect(sentTo("listen", "system-audio-data")).toEqual([]);

    await w.listenService.handleListenRequest("Listen");

    const result = await w.listenService.handleSendSystemAudioContent({
      data: "BBBB",
      mimeType: undefined,
    });

    expect(result).toEqual({ success: true });
    await vi.waitFor(() =>
      expect(relay.latest().received).toContainEqual(
        expect.objectContaining({
          type: "AUDIO",
          stream: "them",
          data: "BBBB",
          mimeType: "audio/pcm;rate=16000",
        }),
      ),
    );
    expect(sentTo("listen", "system-audio-data")).toEqual([{ data: "BBBB" }]);
  });

  test("the relay closing with 4429 stops listening and reports the audio quota", async () => {
    await w.listenService.handleListenRequest("Listen");

    relay
      .latest()
      .close({ code: 4429, reason: "quota resetAt=2026-11-29T00:00:00.000Z" });

    await vi.waitFor(() =>
      expect(sentTo("header", "stt:quotaExceeded")).toEqual([
        { resetAt: "2026-11-29T00:00:00.000Z" },
      ]),
    );
    expect(lastResult()).toEqual({
      success: false,
      nextStatus: "beforeSession",
      error: "STT_AUDIO_QUOTA_EXCEEDED",
    });
    expect(sentTo("listen", "stt:quotaExceeded")).toEqual([
      { resetAt: "2026-11-29T00:00:00.000Z" },
    ]);
    expect(sentTo("listen", "session-state-changed")).toContainEqual({
      isActive: false,
      mode: "quotaExceeded",
    });
    expect(w.listenService.isSessionActive()).toBe(false);
  });

  test("the relay dropping an open connection ends the session without a quota message", async () => {
    await w.listenService.handleListenRequest("Listen");

    relay.latest().close({ code: 1011, reason: "restart" });

    await vi.waitFor(() =>
      expect(w.listenService.isSessionActive()).toBe(false),
    );
    expect(sentTo("header", "stt:quotaExceeded")).toEqual([]);
  });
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

  const sayTurns = async (sessionId: string, turns: string[]) => {
    for (const [index, text] of turns.entries()) {
      relay.latest().send({
        type: "PARTIAL",
        stream: index % 2 === 0 ? "me" : "them",
        text,
      });
      relay.latest().send({
        type: "TURN_COMPLETE",
        stream: index % 2 === 0 ? "me" : "them",
      });
      await vi.waitFor(() =>
        expect(
          w.repositories.stt.getAllTranscriptsBySessionId(sessionId),
        ).toHaveLength(index + 1),
      );
    }
  };

  const turns = [
    "We need to talk about the budget for the launch",
    "Yes, the budget is tight this quarter, we should plan",
    "Then let us agree on OKR targets for the team today",
  ];

  test("after enough conversation the LLM analysis is shown in the window and saved for recovery", async () => {
    w.chat.mockResolvedValue({ content: analysisAnswer });
    await w.listenService.handleListenRequest("Listen");
    const sessionId = currentSessionId();

    await sayTurns(sessionId, turns);

    await vi.waitFor(() =>
      expect(sentTo("listen", "summary-update")).toHaveLength(2),
    );
    const [initial, analysis] = sentTo("listen", "summary-update");
    expect(initial).toEqual({
      summary: [],
      actions: [],
      followUps: [],
      presetId: "meetings",
    });
    expect(analysis).toMatchObject({
      summary: ["Budget is tight this quarter"],
      actions: [
        "❓ Who owns the launch?",
        "📘 Define OKR",
        "🌐 Search: market size 2026",
      ],
      followUps: [
        "✉️ Draft a follow-up email",
        "✅ Generate action items",
        "📝 Show summary",
      ],
      presetId: "meetings",
    });

    expect(w.chat).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: "meeting_analysis",
        userContent: "",
        role: expect.stringContaining("You are a meeting assistant."),
        context: {
          previousItems: [],
          transcript: turns
            .map((text, index) => `${index % 2 === 0 ? "me" : "them"}: ${text}`)
            .join("\n"),
        },
      }),
    );

    await vi.waitFor(() =>
      expect(
        w.repositories.summary.getAllInsightsBySessionId(sessionId),
      ).toHaveLength(1),
    );
    expect(
      w.repositories.summary.getAllInsightsBySessionId(sessionId)[0],
    ).toMatchObject({
      session_id: sessionId,
      payload: {
        summary: ["Budget is tight this quarter"],
        actions: [
          "❓ Who owns the launch?",
          "📘 Define OKR",
          "🌐 Search: market size 2026",
        ],
        sections: [],
      },
    });
    expect(
      w.repositories.summary.getSummaryBySessionId(sessionId),
    ).toMatchObject({
      model: "server",
      tldr: "Budget is tight this quarter",
      action_json: JSON.stringify([
        "❓ Who owns the launch?",
        "📘 Define OKR",
        "🌐 Search: market size 2026",
      ]),
    });
    expect(w.listenService.getCurrentSessionData()).toMatchObject({
      totalTexts: 3,
      analysisData: { conversationLength: 3 },
    });
  });

  test("an analysis round leaves no file in the folder the app runs from", async () => {
    // The old summaryService appended each round to `<cwd>/response.txt`.
    const appFolder = fs.mkdtempSync(path.join(os.tmpdir(), "whisper-cwd-"));
    const startFolder = process.cwd();
    process.chdir(appFolder);
    try {
      w.chat.mockResolvedValue({ content: analysisAnswer });
      await w.listenService.handleListenRequest("Listen");

      await sayTurns(currentSessionId(), turns);

      await vi.waitFor(() =>
        expect(sentTo("listen", "summary-update")).toHaveLength(2),
      );
      expect(fs.readdirSync(appFolder)).toEqual([]);
    } finally {
      process.chdir(startFolder);
      fs.rmSync(appFolder, { recursive: true, force: true });
    }
  });

  test("a non-JSON analysis answer shows the default actions", async () => {
    w.chat.mockResolvedValue({ content: "I could not analyse this." });
    await w.listenService.handleListenRequest("Listen");

    await sayTurns(currentSessionId(), turns);

    await vi.waitFor(() =>
      expect(sentTo("listen", "summary-update")).toHaveLength(2),
    );
    expect(sentTo("listen", "summary-update")[1]).toMatchObject({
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
    w.chat.mockResolvedValue({
      content: JSON.stringify({
        sections: [
          { type: "opportunities", items: ["Upsell the team plan"] },
          { type: "objections", items: ["Price is too high"] },
          { type: "follow_ups", items: ["Send pricing"] },
        ],
      }),
    });
    await w.listenService.handleListenRequest("Listen");
    const preset = await w.listenService.setAnalysisPreset({
      presetId: "sales",
    });
    expect(preset).toEqual({ success: true });

    await sayTurns(currentSessionId(), turns);

    await vi.waitFor(() =>
      expect(sentTo("listen", "summary-update")).toHaveLength(2),
    );
    expect(w.chat).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: "sales_analysis",
        role: expect.stringContaining("You are a real-time AI sales assistant"),
      }),
    );
    expect(sentTo("listen", "summary-update")[1]).toMatchObject({
      summary: ["Upsell the team plan"],
      actions: [
        "❗❗ Objection: Price is too high",
        "📈 Sales Follow-Up: Send pricing",
      ],
      presetId: "sales",
    });
    expect(w.listenService.getAnalysisContext()).toEqual({
      analysisProfile: "sales_analysis",
      selectedPresetId: "sales",
      roleText: expect.stringContaining(
        "You are a real-time AI sales assistant",
      ),
    });
  });

  test("an unknown preset is reported and clears the role", async () => {
    const result = await w.listenService.setAnalysisPreset({
      presetId: "no-such-preset",
    });

    expect(result).toEqual({ success: false, error: "preset_not_found" });
    expect(w.listenService.getAnalysisContext().roleText).toBe("");
  });
});
