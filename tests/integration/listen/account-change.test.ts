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
import { createAgentClient } from "@/main/agent/agent-client";
import { createChatTitles } from "@/main/agent/chat-titles";
import { createAiSettings } from "@/main/agent/ai-settings";
import { createAskService, type AskService } from "@/main/ask/ask-service";
import type { CurrentUser } from "@/main/auth/current-user";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import { startFakeSoniox, type FakeSoniox } from "@/tests/support/fake-soniox";
import { CLIENT_VERSIONS } from "@/tests/support/fake-whisper-app";
import {
  buildListen,
  closeSoniox,
  holdAnswers,
  type ListenWorld,
} from "@/tests/support/listen-setup";

const SECRET = "The salary offer is ninety thousand.";
const LAST_WORDS = "Keep that between us please.";

const secondUser: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "second-session-uuid",
  profile: { uid: "user-2" },
};
const signedOut: CurrentUser = { kind: "signedOut" };

let soniox: FakeSoniox;
let w: ListenWorld;
let ask: AskService;

const live = () => w.listenService.getCurrentSessionData();

const firstUsersSession = () => {
  const session = w.repositories.conversations
    .forUser("user-1")
    .list()
    .find((row) => row.session_type === "listen");
  if (!session) throw new Error("The first user has no Listen session");
  return session.id;
};

const savedLines = () =>
  w.repositories.conversations
    .of(firstUsersSession())
    .transcripts()
    .map((row) => row.text);

const say = async (text: string) => {
  const heard = live().conversationHistory.length;
  soniox.partial({ stream: "them", text });
  soniox.endTurn({ stream: "them" });
  await vi.waitFor(() =>
    expect(live().conversationHistory).toHaveLength(heard + 1),
  );
};

const listenAndSay = async (text: string) => {
  await w.listenService.act({ action: "start" });
  await say(text);
};

const hitTheDailyLimit = async () => {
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
  await vi.waitFor(() => expect(live().sessionId).toBeNull());
  w.whisperApp.grantLeases();
};

const askSomething = async () => {
  ask.newChat();
  await ask.askFromAskWindow({
    userPrompt: "What did they say?",
    useScreenCapture: false,
  });
  return JSON.stringify(w.whisperApp.agentRequests().at(-1));
};

const secondUsersChats = () =>
  w.repositories.conversations
    .forUser("user-2")
    .list()
    .map((row) => row.session_type);

const shownInListen = () => JSON.stringify(w.windows.eventsTo("listen"));

beforeAll(async () => {
  soniox = await startFakeSoniox();
});

afterAll(async () => {
  await soniox.stop();
});

beforeEach(() => {
  soniox.connections.length = 0;
  w = buildListen({ sonioxUrl: soniox.url });
  w.windows.open("ask", { visible: true });
  const whisperApp = {
    apiBaseUrl: w.whisperApp.baseUrl,
    fetch: whisperAppFetch({
      fetch: w.whisperApp.fetch,
      versions: CLIENT_VERSIONS,
    }),
    currentUser: () => w.user.current,
  };
  ask = createAskService({
    repositories: w.repositories,
    agent: createAgentClient(whisperApp),
    titles: createChatTitles(whisperApp),
    aiSettings: createAiSettings({ ...whisperApp, windows: w.windows }),
    windows: w.windows,
    currentUser: whisperApp.currentUser,
    listenHistory: w.listenService,
    presets: w.presets,
    captureScreen: async () => null,
  });
});

afterEach(async () => {
  await closeSoniox({ soniox, listenService: w.listenService });
  w.closeDatabase();
});

describe("what the first user said stays theirs when another account signs in", () => {
  test("Ask carries it for the user who said it", async () => {
    await listenAndSay(SECRET);

    expect(await askSomething()).toContain(SECRET);
  });

  test("after the daily limit stopped the transcription", async () => {
    await listenAndSay(SECRET);
    await hitTheDailyLimit();

    w.changeUser(signedOut);
    w.changeUser(secondUser);

    expect(await askSomething()).not.toContain(SECRET);
    expect(secondUsersChats()).toEqual(["ask"]);
  });

  test.each(["listening", "paused"] as const)(
    "while Listen is %s",
    async (state) => {
      await listenAndSay(SECRET);
      if (state === "paused") await w.listenService.act({ action: "pause" });

      w.changeUser(secondUser);

      expect(await askSomething()).not.toContain(SECRET);
      expect(secondUsersChats()).toEqual(["ask"]);
    },
  );

  test("while Done is still closing the session, and no summary is asked on the new account", async () => {
    await listenAndSay(SECRET);
    const done = w.listenService.act({ action: "finish" });

    w.changeUser(secondUser);
    const asked = await askSomething();
    await done;

    expect(asked).not.toContain(SECRET);
    expect(w.answer).not.toHaveBeenCalled();
  });

  test("a round that fails after the change says nothing in the next user's Listen", async () => {
    const releaseAnswers = holdAnswers(w);
    await listenAndSay("What salary did they offer you?");
    await vi.waitFor(() => expect(w.answer).toHaveBeenCalled());
    w.windows.reset();
    w.windows.open("listen", { visible: true });

    w.changeUser(secondUser);
    await vi.waitFor(() => expect(w.listenService.isListening()).toBe(false));
    releaseAnswers();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(shownInListen()).not.toContain("listen:analysis-failed");
  });

  test("a stranded session is no longer offered or resumed", async () => {
    await listenAndSay(SECRET);
    const sessionId = firstUsersSession();
    await closeSoniox({ soniox, listenService: w.listenService });
    w.listenService = w.restart();
    await w.listenService.bootstrapRecovery();
    expect(w.listenService.getStrandedSessionInfo()?.id).toBe(sessionId);
    w.windows.reset();
    w.windows.open("recoveryToast", { visible: true });

    w.changeUser(secondUser);

    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
    expect(w.windows.isVisible({ window: "recoveryToast" })).toBe(false);
    await expect(
      w.listenService.handleRecoveryAction({ action: "resume", sessionId }),
    ).resolves.toEqual({ success: false, error: "Session mismatch" });
    expect(shownInListen()).not.toContain(SECRET);
  });
});

describe("a Listen session whose user signs out", () => {
  test("stops: nothing is transcribed, both windows are before the session, and Listen is hidden", async () => {
    await listenAndSay(SECRET);
    w.windows.reset();
    w.windows.open("listen", { visible: true });
    w.windows.open("header", { visible: true });

    w.changeUser(signedOut);

    await vi.waitFor(() => expect(w.listenService.isListening()).toBe(false));
    await vi.waitFor(() =>
      expect(w.windows.eventsTo("header").at(-1)).toEqual([
        "listen:state-changed",
        { status: "beforeSession" },
      ]),
    );
    expect(w.windows.isVisible({ window: "listen" })).toBe(false);
    expect(w.windows.requests).toContainEqual({
      method: "reload",
      window: "listen",
    });
  });

  test("keeps its last words in the session, and shows them to nobody", async () => {
    await listenAndSay(SECRET);
    soniox.partial({ stream: "them", text: LAST_WORDS });
    await vi.waitFor(() => expect(shownInListen()).toContain(LAST_WORDS));
    w.windows.reset();
    w.windows.open("listen", { visible: true });

    w.changeUser(secondUser);

    await vi.waitFor(() => expect(savedLines()).toContain(LAST_WORDS));
    await vi.waitFor(() => expect(w.listenService.isListening()).toBe(false));
    expect(shownInListen()).not.toContain(LAST_WORDS);
    expect(live()).toEqual({ sessionId: null, conversationHistory: [] });
  });

  test("a lease answer that comes late does not stop the next user's start", async () => {
    const answerLeases = w.whisperApp.holdLeases();
    const firstStart = w.listenService.act({ action: "start" });
    await vi.waitFor(() => expect(live().sessionId).not.toBeNull());
    const first = firstUsersSession();

    w.changeUser(secondUser);
    const presses: Promise<void>[] = [];
    await vi.waitFor(() => {
      presses.push(w.listenService.act({ action: "start" }));
      expect(live().sessionId).not.toBeNull();
    });
    answerLeases();
    await Promise.all([firstStart, ...presses]);

    expect(live().sessionId).not.toBeNull();
    expect(live().sessionId).not.toBe(first);
    expect(w.listenService.isListening()).toBe(true);
  });

  test("that they had finished is ended with its last round as the summary", async () => {
    await listenAndSay(SECRET);
    const sessionId = firstUsersSession();
    const firstUser = w.user.current;
    w.repositories.conversations.record.insights({
      sessionId,
      analysisRound: 1,
      payload: {
        summary: ["An offer was made."],
        actions: [],
        followUps: [],
        sections: [],
      },
    });
    const done = w.listenService.act({ action: "finish" });

    w.changeUser(secondUser);
    await done;
    await vi.waitFor(() =>
      expect(
        w.repositories.session.getById(sessionId)?.ended_at,
      ).not.toBeNull(),
    );

    expect(w.answer).not.toHaveBeenCalled();
    expect(w.repositories.conversations.of(sessionId).summary()).toMatchObject({
      model: "latest_insights",
      bullet_json: JSON.stringify(["An offer was made."]),
    });
    w.changeUser(firstUser);
    await w.listenService.act({ action: "start" });
    expect(live().sessionId).not.toBe(sessionId);
  });

  test("is theirs to go on with when they come back", async () => {
    await listenAndSay(SECRET);
    const first = firstUsersSession();
    const firstUser = w.user.current;
    w.changeUser(secondUser);
    await vi.waitFor(() => expect(w.listenService.isListening()).toBe(false));

    w.changeUser(firstUser);
    await w.listenService.act({ action: "start" });

    expect(live().sessionId).toBe(first);
    expect(live().conversationHistory).toEqual([`them: ${SECRET}`]);
  });

  test("the next user's Listen starts a session of its own", async () => {
    await listenAndSay(SECRET);
    const first = firstUsersSession();

    w.changeUser(signedOut);
    await vi.waitFor(() => expect(w.listenService.isListening()).toBe(false));
    w.changeUser(secondUser);
    await w.listenService.act({ action: "start" });

    expect(live().sessionId).not.toBe(first);
    expect(live().conversationHistory).toEqual([]);
    expect(secondUsersChats()).toEqual(["listen"]);
  });
});

describe("the lease of a user who leaves while listening", () => {
  const leaseEndSessions = () =>
    w.whisperApp.received
      .filter(({ path }) => path.endsWith("/end"))
      .map(({ headers }) => headers["x-session-uuid"]);

  test.each([
    { how: "sign out", next: signedOut },
    { how: "switch account", next: secondUser },
  ])("is ended as that user when they $how", async ({ next }) => {
    await w.listenService.act({ action: "start" });
    await vi.waitFor(() =>
      expect(soniox.connections.length).toBeGreaterThanOrEqual(2),
    );

    w.changeUser(next);

    await vi.waitFor(() =>
      expect(leaseEndSessions()).toEqual(["desktop-session-uuid"]),
    );
  });
});
