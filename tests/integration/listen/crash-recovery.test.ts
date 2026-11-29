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
import type { InsightPayload } from "../../../src/main/listen/summary/insights-repository";
import type { WindowName } from "../../../src/main/window/window-manager";
import type { SessionId } from "../../../src/shared/session-id";
import { startFakeRelay, type FakeRelay } from "../../support/fake-relay";
import {
  buildListen,
  closeListenDatabase,
  closeRelay,
  type ListenWorld,
} from "../../support/listen-setup";

// Crash recovery through the Listen service's public methods: a listen session left open in the
// database (as a crash or a quit leaves it) is found at startup, offered to the header, and then
// resumed, finalized or dismissed. Real services on `:memory:`, the fake relay (listenSetup).

let relay: FakeRelay;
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

const lastResult = () =>
  sentTo({ window: "header", channel: "listen:changeSessionResult" }).at(-1);

const insight = ({
  summary,
  actions = [],
}: {
  summary: string[];
  actions?: string[];
}): InsightPayload => ({ summary, actions, followUps: [], sections: [] });

/** A listen session that was never ended, with its transcript and analysis rounds, as a crash leaves it. */
const leaveSessionOpen = ({
  userId = "user-1",
  transcripts = [
    { speaker: "Me", text: "Before the crash we discussed hiring" },
    { speaker: "Them", text: "And the new office" },
  ],
  insights = [
    insight({ summary: ["Hiring plan"], actions: ["❓ When do we hire?"] }),
  ],
}: {
  userId?: string;
  transcripts?: { speaker: string; text: string }[];
  insights?: InsightPayload[];
} = {}): SessionId => {
  const sessionId = w.repositories.session.create({ userId, type: "listen" });
  if (!sessionId) throw new Error("No session created");
  transcripts.forEach(({ speaker, text }) =>
    w.repositories.stt.addTranscript({ sessionId, speaker, text }),
  );
  insights.forEach((payload, index) =>
    w.repositories.summary.saveInsight({
      sessionId,
      analysisRound: index + 1,
      payload,
    }),
  );
  return sessionId;
};

/** Quits the running Listen and starts a new one over the same database, as reopening the app does. */
const restartApp = async () => {
  await closeRelay({ relay, listenService: w.listenService });
  w.windows.reset();
  w.listenService = w.restart();
};

const say = async ({
  sessionId,
  text,
  count,
}: {
  sessionId: string;
  text: string;
  count: number;
}) => {
  relay.latest().send({ type: "PARTIAL", stream: "me", text });
  relay.latest().send({ type: "TURN_COMPLETE", stream: "me" });
  await vi.waitFor(() =>
    expect(
      w.repositories.stt.getAllTranscriptsBySessionId(sessionId),
    ).toHaveLength(count),
  );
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
  vi.useRealTimers();
  await closeRelay({ relay, listenService: w.listenService });
  closeListenDatabase();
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

  test("a session the user ended with Done is not offered at the next start", async () => {
    await w.listenService.handleListenRequest("Listen");
    const { sessionId } = w.listenService.getCurrentSessionData();
    if (!sessionId) throw new Error("No listen session");
    await say({ sessionId, text: "A meeting that ended normally", count: 1 });
    await w.listenService.handleListenRequest("Done");

    await restartApp();
    await w.listenService.bootstrapRecovery();

    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toEqual([]);
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
  });

  test("a session the app quit during is offered at the next start", async () => {
    await w.listenService.handleListenRequest("Listen");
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

  test("a session left open with nothing said is not offered", async () => {
    leaveSessionOpen({ transcripts: [], insights: [] });

    await w.listenService.bootstrapRecovery();

    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toEqual([]);
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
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

  test("another user's open session is not offered", async () => {
    leaveSessionOpen({ userId: "someone-else" });

    await w.listenService.bootstrapRecovery();

    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
  });

  test("of several open sessions, the latest is offered", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
    leaveSessionOpen({ transcripts: [{ speaker: "Me", text: "Yesterday" }] });
    vi.setSystemTime(new Date("2026-11-28T10:00:00Z"));
    const latest = leaveSessionOpen({
      transcripts: [{ speaker: "Me", text: "Today" }],
    });
    vi.useRealTimers();

    await w.listenService.bootstrapRecovery();

    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: latest,
    });
  });

  test("a database error while looking offers nothing and does not throw", async () => {
    leaveSessionOpen();
    closeListenDatabase();

    await expect(w.listenService.bootstrapRecovery()).resolves.toBeUndefined();

    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
  });

  test("Listen is blocked, and the header told again, until the user decides", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleListenRequest("Listen");

    expect(lastResult()).toEqual({
      success: false,
      nextStatus: "beforeSession",
    });
    expect(
      sentTo({ window: "header", channel: "listen:stranded-session-detected" }),
    ).toHaveLength(2);
    expect(relay.connections).toHaveLength(0);
    expect(w.listenService.getCurrentSessionData().sessionId).toBeNull();
    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: sessionId,
    });
  });
});

describe("resume", () => {
  test("sends the windows these events, in this order", async () => {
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
        sentTo({ window: "listen", channel: "force-height-recalc" }),
      ).toHaveLength(1),
    );

    const me = { speaker: "Me", text: "Before the crash we discussed hiring" };
    const them = { speaker: "Them", text: "And the new office" };
    expect(w.windows.requests).toEqual([
      {
        method: "send",
        window: "listen",
        channel: "stt-update",
        args: [{ ...me, isFinal: true, isPartial: false }],
      },
      {
        method: "send",
        window: "listen",
        channel: "stt-update",
        args: [{ ...them, isFinal: true, isPartial: false }],
      },
      {
        method: "send",
        window: "listen",
        channel: "listen:sync-conversation-history",
        args: [[me, them]],
      },
      {
        method: "send",
        window: "listen",
        channel: "summary-update",
        args: [
          {
            summary: ["Hiring plan", "Office move"],
            actions: [],
            followUps: ["📝 Show summary"],
            sections: [],
            presetId: null,
          },
        ],
      },
      {
        method: "send",
        window: "listen",
        channel: "summary-update",
        args: [
          {
            summary: ["Hiring plan"],
            actions: ["❓ When do we hire?"],
            followUps: [],
            sections: [],
            presetId: null,
          },
        ],
      },
      {
        method: "send",
        window: "listen",
        channel: "change-listen-capture-state",
        args: [{ status: "start" }],
      },
      {
        method: "send",
        window: "listen",
        channel: "session-state-changed",
        args: [{ isActive: true, mode: "resume" }],
      },
      { method: "setVisibility", window: "listen", visible: true },
      {
        method: "send",
        window: "header",
        channel: "listen:changeSessionResult",
        args: [{ success: true, nextStatus: "inSession" }],
      },
      {
        method: "send",
        window: "listen",
        channel: "force-height-recalc",
        args: [],
      },
    ]);
  });

  test("continues the same session: its transcript, its latest analysis, and the relay", async () => {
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
      analysisData: {
        previousResult: { summary: ["Latest"], actions: ["❓ Who hires?"] },
      },
    });
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
    expect(w.listenService.isSessionActive()).toBe(true);
    expect(relay.latest().received[0]).toMatchObject({ type: "OPEN" });
  });

  test("what is said next is saved in the resumed session", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    await say({ sessionId, text: "Picking up where we left off", count: 3 });

    expect(
      w.repositories.stt.getAllTranscriptsBySessionId(sessionId).at(-1),
    ).toMatchObject({ speaker: "Me", text: "Picking up where we left off" });
    expect(w.listenService.getConversationHistory().at(-1)).toBe(
      "me: Picking up where we left off",
    );
  });

  test("shows every saved line of a long session, in order", async () => {
    const transcripts = Array.from({ length: 150 }, (_, index) => ({
      speaker: index % 2 === 0 ? "Me" : "Them",
      text: `Message ${index + 1}`,
    }));
    const sessionId = leaveSessionOpen({ transcripts, insights: [] });
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    expect(sentTo({ window: "listen", channel: "stt-update" })).toEqual(
      transcripts.map((line) => ({ ...line, isFinal: true, isPartial: false })),
    );
    expect(sentTo({ window: "listen", channel: "summary-update" })).toEqual([]);
  });

  test("shows the analysis rounds with the preset in use", async () => {
    await w.settingsService.saveSettings({ analysisPresetId: "sales" });
    await w.listenService.setAnalysisPreset({ presetId: "sales" });
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    expect(sentTo({ window: "listen", channel: "summary-update" })).toEqual([
      {
        ...insight({
          summary: ["Hiring plan"],
          actions: ["❓ When do we hire?"],
        }),
        presetId: "sales",
      },
    ]);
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
    expect(w.windows.eventsTo("listen")).toEqual([]);
    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
  });

  test("when the relay cannot be reached, it reports the failure", async () => {
    relay.onOpen = (connection) =>
      connection.send({
        type: "ERROR",
        code: "UPSTREAM_UNAVAILABLE",
        message: "Soniox down",
      });
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    // Ten attempts, 300 ms apart, on real time: each attempt waits for the relay's answer.
    const result = await w.listenService.handleRecoveryAction({
      action: "resume",
      sessionId,
    });

    expect(result).toEqual({
      success: false,
      error: "STT resume failed after retries",
    });
    expect(relay.connections).toHaveLength(10);
    expect(
      sentTo({ window: "header", channel: "listen:changeSessionResult" }),
    ).toEqual([]);
  });
});

describe("crashing again", () => {
  test("after a resume, the next start offers the whole session, old and new lines and rounds", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });
    await say({ sessionId, text: "Said after the first crash", count: 3 });
    w.repositories.summary.saveInsight({
      sessionId,
      analysisRound: 2,
      payload: insight({ summary: ["After the first crash"] }),
    });

    await restartApp();
    await w.listenService.bootstrapRecovery();
    await w.listenService.handleRecoveryAction({ action: "resume", sessionId });

    expect(sentTo({ window: "listen", channel: "stt-update" })).toEqual([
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
    expect(sentTo({ window: "listen", channel: "summary-update" })).toEqual([
      { ...insight({ summary: ["After the first crash"] }), presetId: null },
      {
        ...insight({
          summary: ["Hiring plan"],
          actions: ["❓ When do we hire?"],
        }),
        presetId: null,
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
    w.chat.mockResolvedValue({
      content: '{"title":"Hiring sync","summary":"Hiring and office."}',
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
    expect(
      w.repositories.summary.getSummaryBySessionId(sessionId),
    ).toMatchObject({
      tldr: "Hiring and office.",
      model: "comprehensive_summary",
    });
    expect(w.chat).toHaveBeenCalledWith({
      profile: "comprehensive_summary",
      userContent: "",
      context: {
        transcript:
          "Me: Before the crash we discussed hiring\nThem: And the new office",
      },
    });
  });

  test("ends the session even when the summary cannot be made", async () => {
    w.chat.mockRejectedValue(
      new Error("LLM chat API error: 500 Internal Server Error"),
    );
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
    expect(w.repositories.summary.getSummaryBySessionId(sessionId)).toBeNull();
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

    await w.listenService.handleListenRequest("Listen");

    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });
    expect(w.listenService.getCurrentSessionData().sessionId).not.toBe(
      sessionId,
    );
  });
});

describe("dismiss", () => {
  test("frees Listen for a new session, and the session is offered again at the next start", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    const result = await w.listenService.handleRecoveryAction({
      action: "dismiss",
      sessionId,
    });

    expect(result).toEqual({ success: true });
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
    expect(w.repositories.session.getById(sessionId)?.ended_at).toBeNull();
    await w.listenService.handleListenRequest("Listen");
    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });

    await restartApp();
    await w.listenService.bootstrapRecovery();
    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: sessionId,
    });
  });
});

test("an action for another session is refused, and the stranded session kept", async () => {
  const sessionId = leaveSessionOpen();
  await w.listenService.bootstrapRecovery();

  const result = await w.listenService.handleRecoveryAction({
    action: "dismiss",
    sessionId: "other-session",
  });

  expect(result).toEqual({ success: false, error: "Session mismatch" });
  expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
    id: sessionId,
  });
});
