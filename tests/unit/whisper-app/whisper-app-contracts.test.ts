import Store from "electron-store";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { startAuth } from "@/main/auth/auth";
import type { CurrentUser } from "@/main/auth/current-user";
import { toUserState } from "@/main/auth/user-state";
import {
  createLeaseClient,
  type LeaseId,
} from "@/main/listen/stt/lease-client";
import { createSummaryService } from "@/main/listen/summary/summary-service";
import { createLlmClient } from "@/main/llm/llm-client";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import { streamErrorText } from "@/renderer/ask/ask-state";
import { SCREENSHOT, createAskSetup } from "@/tests/unit/ask/ask-setup";
import {
  CLIENT_VERSIONS,
  FAKE_LEASE_KEYS,
  STREAM_QUOTA,
  createFakeWhisperApp,
  type FakeWhisperApp,
  type ReceivedRequest,
} from "@/tests/support/fake-whisper-app";
import { buildListen, openListenDatabase } from "@/tests/support/listen-setup";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

const SESSION_UUID = "3f2b8c1e-6d4a-4e8f-9b7c-2a1d5e6f7a8b";

const signedIn: CurrentUser = {
  kind: "signedIn",
  sessionUuid: SESSION_UUID,
  profile: { uid: "user_2abc" },
};

const versionHeaders = {
  "x-app-version": CLIENT_VERSIONS.appVersion,
  "x-os-version": CLIENT_VERSIONS.osVersion,
};

const jsonHeaders = { "content-type": "application/json", ...versionHeaders };

const sessionHeaders = { ...jsonHeaders, "x-session-uuid": SESSION_UUID };

const whisperAppProfile = {
  uid: "user_2abc",
  email: "ann@example.com",
  displayName: "Ann Lee",
  plan: "pro",
  apiQuota: { daily: 60, used: 3, remaining: 57 },
  sttQuota: {
    audioSecondsUsed: 120,
    audioSecondsLimit: 1200,
    audioSecondsRemaining: 1080,
    resetAt: "2026-12-06T00:00:00.000Z",
  },
};

let whisperApp: FakeWhisperApp;

const desktopFetch = () =>
  whisperAppFetch({ fetch: whisperApp.fetch, versions: CLIENT_VERSIONS });

const sentTo = (path: string): ReceivedRequest[] =>
  whisperApp.received.filter((request) => request.path === path);

const onlyRequestTo = (path: string): ReceivedRequest => {
  const requests = sentTo(path);
  const [request] = requests;
  if (!request || requests.length > 1)
    throw new Error(`expected one request to ${path}, got ${requests.length}`);
  return request;
};

beforeEach(() => {
  whisperApp = createFakeWhisperApp();
});

describe("auth, WhisperAPP src/app/api/auth", () => {
  let opened: string[];

  const launch = () =>
    startAuth({
      store: new Store<Record<string, unknown>>(),
      apiBaseUrl: whisperApp.baseUrl,
      fetch: desktopFetch(),
      openBrowser: async (url) => {
        opened.push(url);
      },
      users: { findOrCreate: () => undefined },
      sessions: { endAllActiveSessions: () => ({ changes: 0 }) },
    });

  beforeEach(() => {
    opened = [];
  });

  describe("POST /api/auth/session/init, src/app/api/auth/session/init/route.ts", () => {
    test("sends no body and the version headers, then opens the session page of the uuid WhisperAPP answers", async () => {
      const auth = await launch();
      whisperApp.answerOnceWith({
        path: "/api/auth/session/init",
        body: {
          success: true,
          data: { session_uuid: SESSION_UUID },
          message: "Session created successfully",
        },
      });

      expect(await auth.startSignIn()).toEqual({
        success: true,
        sessionUuid: SESSION_UUID,
      });
      expect(onlyRequestTo("/api/auth/session/init")).toEqual({
        method: "POST",
        path: "/api/auth/session/init",
        headers: jsonHeaders,
        body: undefined,
      });
      expect(opened).toEqual([`${whisperApp.baseUrl}/session/${SESSION_UUID}`]);
    });

    test("a 500 { success: false, error, code } fails the sign-in start with the status", async () => {
      const auth = await launch();
      whisperApp.answerOnceWith({
        path: "/api/auth/session/init",
        status: 500,
        body: { success: false, error: "Failed to create session", code: 500 },
      });

      expect(await auth.startSignIn()).toEqual({
        success: false,
        error: "Session initialization failed: 500",
      });
      expect(opened).toEqual([]);
    });
  });

  describe("GET /api/auth/session/:uuid, src/app/api/auth/session/[uuid]/route.ts", () => {
    test("sends a GET with the version headers and goes on to the profile when the status is authenticated", async () => {
      const auth = await launch();
      whisperApp.signInInBrowser({
        sessionUuid: SESSION_UUID,
        profile: whisperAppProfile,
      });

      await auth.completeSignIn({ sessionUuid: SESSION_UUID });

      expect(onlyRequestTo(`/api/auth/session/${SESSION_UUID}`)).toEqual({
        method: "GET",
        path: `/api/auth/session/${SESSION_UUID}`,
        headers: jsonHeaders,
        body: undefined,
      });
      expect(whisperApp.requests).toEqual([
        `GET /api/auth/session/${SESSION_UUID}`,
        `GET /api/auth/user-by-session/${SESSION_UUID}`,
      ]);
    });

    test("a pending or expired status refuses the sign-in and asks for no profile", async () => {
      const auth = await launch();

      for (const status of ["pending", "expired"]) {
        whisperApp.answerOnceWith({
          path: `/api/auth/session/${SESSION_UUID}`,
          body: { success: true, data: { status } },
        });
        await expect(
          auth.completeSignIn({ sessionUuid: SESSION_UUID }),
        ).rejects.toThrow(`Session status: ${status}`);
      }
      expect(sentTo(`/api/auth/user-by-session/${SESSION_UUID}`)).toEqual([]);
      expect(auth.currentUser()).toEqual({ kind: "signedOut" });
    });

    test("an unknown uuid, 404 { success: true, data: { status: 'not_found' } }, refuses the sign-in", async () => {
      const auth = await launch();

      await expect(
        auth.completeSignIn({ sessionUuid: SESSION_UUID }),
      ).rejects.toThrow("HTTP 404: Session validation failed");
      expect(auth.currentUser()).toEqual({ kind: "signedOut" });
    });

    test("a malformed id, 400 { success: false, error: 'Invalid UUID format', code: 400 }, refuses the sign-in with WhisperAPP's error and asks for no profile", async () => {
      const auth = await launch();
      const malformed = "not-a-uuid";
      whisperApp.answerOnceWith({
        path: `/api/auth/session/${malformed}`,
        status: 400,
        body: { success: false, error: "Invalid UUID format", code: 400 },
      });

      await expect(
        auth.completeSignIn({ sessionUuid: malformed }),
      ).rejects.toThrow("Invalid UUID format");
      expect(whisperApp.requests).toEqual([
        `GET /api/auth/session/${malformed}`,
      ]);
      expect(auth.currentUser()).toEqual({ kind: "signedOut" });
    });
  });

  describe("GET /api/auth/user-by-session/:sessionUuid, src/app/api/auth/user-by-session/[sessionUuid]/route.ts", () => {
    test("sends a GET with the version headers and keeps every profile field WhisperAPP answers", async () => {
      const auth = await launch();
      whisperApp.signInInBrowser({
        sessionUuid: SESSION_UUID,
        profile: whisperAppProfile,
      });

      await auth.completeSignIn({ sessionUuid: SESSION_UUID });

      expect(
        onlyRequestTo(`/api/auth/user-by-session/${SESSION_UUID}`),
      ).toEqual({
        method: "GET",
        path: `/api/auth/user-by-session/${SESSION_UUID}`,
        headers: jsonHeaders,
        body: undefined,
      });
      expect(auth.currentUser()).toEqual({
        kind: "signedIn",
        sessionUuid: SESSION_UUID,
        profile: whisperAppProfile,
      });
    });

    test("plan, apiQuota { daily, used, remaining } and sttQuota { audioSeconds*, resetAt } become the windows' Plan", async () => {
      const auth = await launch();
      whisperApp.signInInBrowser({
        sessionUuid: SESSION_UUID,
        profile: whisperAppProfile,
      });

      await auth.completeSignIn({ sessionUuid: SESSION_UUID });

      expect(toUserState(auth.currentUser()).currentUser?.plan).toEqual({
        name: "pro",
        responses: { limit: 60, used: 3, remaining: 57 },
        listening: { limit: 1200, used: 120, remaining: 1080 },
        resetsAt: "2026-12-06T00:00:00.000Z",
      });
    });

    test("a 401 { success: false, error, code } refuses the sign-in with WhisperAPP's error", async () => {
      const auth = await launch();
      whisperApp.answerOnceWith({
        path: `/api/auth/session/${SESSION_UUID}`,
        body: { success: true, data: { status: "authenticated" } },
      });

      await expect(
        auth.completeSignIn({ sessionUuid: SESSION_UUID }),
      ).rejects.toThrow("Invalid session");
      expect(auth.currentUser()).toEqual({ kind: "signedOut" });
    });
  });
});

describe("POST /api/llm/chat, WhisperAPP src/app/api/llm/chat/route.ts", () => {
  const openDatabases: Array<() => void> = [];
  afterEach(() => {
    for (const close of openDatabases.splice(0)) close();
  });

  const analysisAnswer = (items: string[]) =>
    JSON.stringify({ sections: [{ type: "questions", items }] });

  const buildSummary = () => {
    const { repositories, close } = openListenDatabase();
    openDatabases.push(close);
    const windows = createWindowsRecorder({ open: ["listen"] });
    const llm = createLlmClient({
      apiBaseUrl: whisperApp.baseUrl,
      fetch: desktopFetch(),
      currentUser: () => signedIn,
    });
    const summary = createSummaryService({
      llm,
      sessions: repositories.session,
      conversations: repositories.conversations,
      presets: { list: () => [] },
      windows,
      triggers: {
        analysisStep: 2,
        recapStep: 15,
        smartTrigger: { enabled: false },
      },
    });
    return { summary, windows };
  };

  const chatAnswer = (content: string) =>
    whisperApp.answerOnceWith({
      path: "/api/llm/chat",
      body: {
        success: true,
        content,
        usageMetadata: {
          totalTokens: 120,
          promptTokens: 100,
          completionTokens: 20,
        },
      },
    });

  test("summary-service analysis sends profile, empty role and userContent, and context { previousItems, transcript } with the session header", async () => {
    const { summary, windows } = buildSummary();
    chatAnswer(analysisAnswer(["What is the budget?"]));
    chatAnswer(analysisAnswer(["Who owns the launch?"]));

    await summary.addConversationTurn({
      speaker: "Me",
      text: "We should plan the launch",
    });
    await summary.addConversationTurn({
      speaker: "Them",
      text: "The budget is not settled",
    });
    await summary.addConversationTurn({
      speaker: "Me",
      text: "Then we decide next week",
    });
    await summary.addConversationTurn({
      speaker: "Them",
      text: "Fine, I will draft it",
    });

    const requests = sentTo("/api/llm/chat");
    expect(
      requests.map(({ method, headers }) => ({ method, headers })),
    ).toEqual([
      { method: "POST", headers: sessionHeaders },
      { method: "POST", headers: sessionHeaders },
    ]);
    expect(requests.map(({ body }) => body)).toEqual([
      {
        profile: "meeting_analysis",
        role: "",
        userContent: "",
        context: {
          previousItems: [],
          transcript:
            "me: We should plan the launch\nthem: The budget is not settled",
        },
      },
      {
        profile: "meeting_analysis",
        role: "",
        userContent: "",
        context: {
          previousItems: ["❓ What is the budget?"],
          transcript:
            "me: Then we decide next week\nthem: Fine, I will draft it",
        },
      },
    ]);
    expect(
      windows
        .argsSentTo({ window: "listen", channel: "summary-update" })
        .map(([update]) => update.actions),
    ).toContainEqual(["❓ Who owns the launch?"]);
  });

  test("listen-service comprehensive summary sends profile comprehensive_summary, empty userContent and context { transcript }", async () => {
    const w = buildListen({
      sonioxUrl: "ws://127.0.0.1:9/unused",
      chatThrough: "whisperApp",
    });
    const sessionId = w.repositories.session.create({
      userId: "user-1",
      type: "listen",
    });
    if (!sessionId) throw new Error("No session created");
    w.repositories.conversations.record.transcript({
      sessionId,
      speaker: "Me",
      text: "We agreed on the budget",
    });
    w.repositories.conversations.record.transcript({
      sessionId,
      speaker: "Them",
      text: "And the launch date",
    });
    w.whisperApp.answerOnceWith({
      path: "/api/llm/chat",
      body: {
        success: true,
        content:
          '```json\n{"title":"Budget review","summary":"Budget agreed.","key_topics":["budget"],"action_items":["Book the launch"]}\n```',
        usageMetadata: {
          totalTokens: 120,
          promptTokens: 100,
          completionTokens: 20,
        },
      },
    });
    await w.listenService.bootstrapRecovery();

    await w.listenService.handleRecoveryAction({
      action: "finalize",
      sessionId,
    });

    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.title).toBe(
        "Budget review",
      ),
    );
    const [request] = w.whisperApp.received.filter(
      ({ path }) => path === "/api/llm/chat",
    );
    expect(request).toEqual({
      method: "POST",
      path: "/api/llm/chat",
      headers: {
        ...jsonHeaders,
        "x-session-uuid": "desktop-session-uuid",
      },
      body: {
        profile: "comprehensive_summary",
        userContent: "",
        context: {
          transcript: "Me: We agreed on the budget\nThem: And the launch date",
        },
      },
    });
    expect(w.repositories.conversations.of(sessionId).summary()).toMatchObject({
      tldr: "Budget agreed.",
      bullet_json: '["budget"]',
      action_json: '["Book the launch"]',
    });
  });

  const chatRefusedWith = ({
    status,
    error,
  }: {
    status: number;
    error: string;
  }) => {
    whisperApp.answerOnceWith({
      path: "/api/llm/chat",
      status,
      body: { success: false, error, code: status },
    });
    return createLlmClient({
      apiBaseUrl: whisperApp.baseUrl,
      fetch: desktopFetch(),
      currentUser: () => signedIn,
    }).chat({ profile: "comprehensive_summary", userContent: "" });
  };

  test("a 429 { success: false, error, code } rejects with WhisperAPP's error text", async () => {
    await expect(
      chatRefusedWith({
        status: 429,
        error: "Rate limit exceeded. Please try again later.",
      }),
    ).rejects.toThrow("Rate limit exceeded. Please try again later.");
  });

  test("a session 401 { success: false, error: 'Invalid session', code: 401 } rejects with WhisperAPP's error text", async () => {
    await expect(
      chatRefusedWith({ status: 401, error: "Invalid session" }),
    ).rejects.toThrow("Invalid session");
  });

  test("a 200 { success: true, content: string, usageMetadata } resolves with content", async () => {
    whisperApp.answerOnceWith({
      path: "/api/llm/chat",
      body: {
        success: true,
        content: "The answer",
        usageMetadata: { totalTokens: 3, promptTokens: 2, completionTokens: 1 },
      },
    });

    await expect(
      createLlmClient({
        apiBaseUrl: whisperApp.baseUrl,
        fetch: desktopFetch(),
        currentUser: () => signedIn,
      }).chat({ profile: "comprehensive_summary", userContent: "" }),
    ).resolves.toEqual({ content: "The answer" });
  });
});

describe("POST /api/llm/stream, WhisperAPP src/app/api/llm/stream/route.ts and src/lib/llm/answer-stream.ts", () => {
  let ask: ReturnType<typeof createAskSetup>;

  beforeEach(() => {
    ask = createAskSetup({
      llm: createLlmClient({
        apiBaseUrl: whisperApp.baseUrl,
        fetch: desktopFetch(),
        currentUser: () => signedIn,
      }),
    });
  });

  afterEach(() => ask.close());

  const event = (data: unknown) => `data: ${JSON.stringify(data)}\n\n`;
  const text = (content: string) =>
    event({ choices: [{ delta: { content } }] });
  const done = "data: [DONE]\n\n";

  const typeInAsk = ({
    userPrompt,
    useScreenCapture = false,
    webSearchEnabled = false,
  }: {
    userPrompt: string;
    useScreenCapture?: boolean;
    webSearchEnabled?: boolean;
  }) =>
    ask.askService.sendMessageManual({
      userPrompt,
      useScreenCapture,
      webSearchEnabled,
    });

  test("a typed question sends profile, userContent and context { transcript, previousItems: [] } with the session header", async () => {
    ask.listen.history = ["me: we talked about pricing"];

    await typeInAsk({ userPrompt: "What did we decide?" });

    expect(onlyRequestTo("/api/llm/stream")).toEqual({
      method: "POST",
      path: "/api/llm/stream",
      headers: sessionHeaders,
      body: {
        profile: "whisper",
        userContent: "What did we decide?",
        context: {
          transcript: "me: we talked about pricing",
          previousItems: [],
        },
      },
    });
  });

  test("without a transcript it sends the placeholder WhisperAPP drops from the prompt (DESKTOP_EMPTY_HISTORY), with web search forceSearch true", async () => {
    await typeInAsk({ userPrompt: "Latest news?", webSearchEnabled: true });

    expect(onlyRequestTo("/api/llm/stream").body).toMatchObject({
      context: {
        transcript: expect.stringContaining(
          "No conversation history available",
        ),
      },
    });

    expect(onlyRequestTo("/api/llm/stream").body).toEqual({
      profile: "whisper",
      userContent: "Latest news?",
      context: {
        transcript: "No conversation history available.",
        previousItems: [],
      },
      forceSearch: true,
    });
  });

  test("a definition pill sends context null", async () => {
    ask.listen.history = ["me: we use an API"];

    await ask.askService.sendMessage({ userPrompt: "📘 Define API" });

    expect(onlyRequestTo("/api/llm/stream").body).toEqual({
      profile: "meeting_define",
      userContent: "📘 Define API",
      context: null,
    });
  });

  test("with a screenshot it sends userContent as text and image_url parts", async () => {
    await typeInAsk({
      userPrompt: "What is on screen?",
      useScreenCapture: true,
    });

    expect(onlyRequestTo("/api/llm/stream").body).toMatchObject({
      userContent: [
        { type: "text", text: "What is on screen?" },
        {
          type: "image_url",
          image_url: { url: `data:image/jpeg;base64,${SCREENSHOT}` },
        },
      ],
    });
  });

  test("reads data: events framed by blank lines, one or several per chunk, until [DONE]", async () => {
    whisperApp.streamOnceWith({
      chunks: [
        text("Hello"),
        `${text(" wide")}${text(" world")}`,
        done,
        text("!"),
      ],
    });

    await typeInAsk({ userPrompt: "Say hello" });

    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Hello wide world",
      citations: [],
    });
  });

  test("reads the searching status, its query, and the citations", async () => {
    const citations = [
      { url: "https://example.com/a", title: "A", snippet: "first" },
    ];
    whisperApp.streamOnceWith({
      chunks: [
        event({ status: "searching" }),
        event({ status: "searching", query: "launch news" }),
        event({ citations }),
        text("Found it"),
        done,
      ],
    });

    await typeInAsk({ userPrompt: "Search it", webSearchEnabled: true });

    expect(
      ask.states().map(({ thread }) => thread.at(-1)?.answer),
    ).toContainEqual(
      expect.objectContaining({
        searching: true,
        searchQueries: ["launch news"],
      }),
    );
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Found it",
      citations: [{ url: "https://example.com/a", title: "A" }],
    });
  });

  test("an event split across two chunks still reaches the answer", async () => {
    const split = text(" world");
    whisperApp.streamOnceWith({
      chunks: [text("Hello"), split.slice(0, 20), split.slice(20), done],
    });

    await typeInAsk({ userPrompt: "Say hello" });

    expect(ask.answerText()).toBe("Hello world");
  });

  test("a Greek character whose UTF-8 bytes are split across two chunks reaches the answer intact", async () => {
    const bytes = new TextEncoder().encode(`${text("Γειά")}${done}`);
    const insideGamma = bytes.indexOf(0xce) + 1;
    whisperApp.streamOnceWith({
      chunks: [bytes.slice(0, insideGamma), bytes.slice(insideGamma)],
    });

    await typeInAsk({ userPrompt: "Say hello in Greek" });

    expect(ask.answerText()).toBe("Γειά");
  });

  test("the X-RateLimit-Limit, -Used and -Remaining headers reach every window as quota:update", async () => {
    await typeInAsk({ userPrompt: "Hi" });

    expect(
      ask.windows.argsSentTo({ window: "header", channel: "quota:update" }),
    ).toEqual([[STREAM_QUOTA]]);
  });

  test("a 429 { success: false, error, code } shows the daily limit in the Ask window", async () => {
    whisperApp.answerOnceWith({
      path: "/api/llm/stream",
      status: 429,
      body: {
        success: false,
        error: "Daily limit reached. Used: 5/5 calls",
        code: 429,
      },
    });

    await typeInAsk({ userPrompt: "Hi" });

    const [error = ""] = ask.failures();
    expect(error).toContain("Daily limit reached. Used: 5/5 calls");
    expect(
      streamErrorText({ error, apiBaseUrl: "https://www.app-whisper.com" }),
    ).toContain("**Daily limit reached**");
  });

  test("a session 401 { success: false, error, code } tells the Ask window WhisperAPP's error text", async () => {
    whisperApp.answerOnceWith({
      path: "/api/llm/stream",
      status: 401,
      body: {
        success: false,
        error: "Invalid or unauthenticated session",
        code: 401,
      },
    });

    await typeInAsk({ userPrompt: "Hi" });

    expect(ask.failures()).toEqual([
      expect.stringContaining("Invalid or unauthenticated session"),
    ]);
  });
});

describe("STT leases, WhisperAPP src/app/api/stt/lease", () => {
  const leaseClient = () =>
    createLeaseClient({
      apiBaseUrl: whisperApp.baseUrl,
      fetch: desktopFetch(),
      currentUser: () => signedIn,
    });

  describe("POST /api/stt/lease, src/app/api/stt/lease/route.ts", () => {
    test("sends an empty object with the session header and reads the granted lease", async () => {
      const answer = await leaseClient().request();

      expect(onlyRequestTo("/api/stt/lease")).toEqual({
        method: "POST",
        path: "/api/stt/lease",
        headers: sessionHeaders,
        body: {},
      });
      expect(answer).toEqual({
        kind: "lease",
        lease: {
          leaseId: "00000000-0000-4000-8000-000000000001",
          leaseSeconds: 300,
          keys: FAKE_LEASE_KEYS,
          quotaStatus: { audioSecondsRemaining: 180 },
        },
      });
    });

    test.each([
      {
        refusal: {
          status: 429,
          body: {
            ok: false,
            code: "STT_AUDIO_QUOTA_EXCEEDED",
            message: "Daily STT limit reached: 180/180 seconds",
            resetAt: "2026-12-06T00:00:00.000Z",
            audioSecondsUsed: 180,
            audioSecondsLimit: 180,
            audioSecondsRemaining: 0,
          },
        },
        answer: {
          kind: "quotaExceeded",
          resetAt: "2026-12-06T00:00:00.000Z",
        },
      },
      {
        refusal: {
          status: 429,
          body: {
            ok: false,
            code: "STT_LEASE_LIMIT",
            message: "Too many open leases",
          },
        },
        answer: { kind: "leaseLimit" },
      },
      {
        refusal: {
          status: 429,
          body: {
            ok: false,
            code: "RATE_LIMITED",
            message: "Rate limit exceeded. Please try again later.",
          },
        },
        answer: { kind: "failed", reason: "HTTP 429" },
      },
      {
        refusal: {
          status: 404,
          body: { ok: false, code: "NOT_FOUND", message: "Session not found" },
        },
        answer: { kind: "signedOut" },
      },
      {
        refusal: {
          status: 401,
          body: {
            ok: false,
            code: "INVALID_SESSION",
            message: "Session not authenticated",
          },
        },
        answer: { kind: "signedOut" },
      },
      {
        refusal: {
          status: 500,
          body: {
            ok: false,
            code: "INTERNAL_ERROR",
            message: "Failed to issue a lease",
          },
        },
        answer: { kind: "failed", reason: "HTTP 500" },
      },
      {
        refusal: {
          status: 502,
          body: {
            ok: false,
            code: "SONIOX_UNAVAILABLE",
            message: "Could not create speech-to-text keys",
          },
        },
        answer: { kind: "failed", reason: "HTTP 502" },
      },
    ])(
      "reads $refusal.status $refusal.body.code as $answer.kind",
      async ({ refusal, answer }) => {
        whisperApp.refuseLeasesWith(refusal);

        expect(await leaseClient().request()).toEqual(answer);
      },
    );
  });

  describe("POST /api/stt/lease/:leaseId/end, src/app/api/stt/lease/[leaseId]/end/route.ts", () => {
    const leaseId = "00000000-0000-4000-8000-000000000001" as LeaseId;

    test("sends { seconds: { me, them } } with the session header and reads 200 { ok: true, givenBackSeconds } as ended", async () => {
      const answer = await leaseClient().end({
        leaseId,
        seconds: { me: 42, them: 17 },
      });

      expect(onlyRequestTo(`/api/stt/lease/${leaseId}/end`)).toEqual({
        method: "POST",
        path: `/api/stt/lease/${leaseId}/end`,
        headers: sessionHeaders,
        body: { seconds: { me: 42, them: 17 } },
      });
      expect(answer).toEqual({ kind: "ended" });
    });

    test("reads 404 LEASE_NOT_FOUND as leaseNotFound, not as a signed-out session", async () => {
      whisperApp.answerOnceWith({
        path: `/api/stt/lease/${leaseId}/end`,
        status: 404,
        body: {
          ok: false,
          code: "LEASE_NOT_FOUND",
          message: "Lease not found",
        },
      });

      expect(
        await leaseClient().end({ leaseId, seconds: { me: 1, them: 1 } }),
      ).toEqual({ kind: "leaseNotFound" });
    });

    test.each([
      {
        status: 404,
        body: { ok: false, code: "NOT_FOUND", message: "Session not found" },
      },
      {
        status: 401,
        body: {
          ok: false,
          code: "INVALID_SESSION",
          message: "Session not authenticated",
        },
      },
    ])("reads $status $body.code as signedOut", async ({ status, body }) => {
      whisperApp.answerOnceWith({
        path: `/api/stt/lease/${leaseId}/end`,
        status,
        body,
      });

      expect(
        await leaseClient().end({ leaseId, seconds: { me: 1, them: 1 } }),
      ).toEqual({ kind: "signedOut" });
    });

    test.each([
      {
        refusal: {
          status: 400,
          body: {
            ok: false,
            code: "BAD_REQUEST",
            message: "seconds.me and seconds.them must be non-negative numbers",
          },
        },
        reason: "HTTP 400",
      },
      {
        refusal: {
          status: 500,
          body: {
            ok: false,
            code: "INTERNAL_ERROR",
            message: "Failed to end the lease",
          },
        },
        reason: "HTTP 500",
      },
    ])(
      "reads $refusal.status $refusal.body.code as failed",
      async ({ refusal, reason }) => {
        whisperApp.answerOnceWith({
          path: `/api/stt/lease/${leaseId}/end`,
          ...refusal,
        });

        expect(
          await leaseClient().end({ leaseId, seconds: { me: 1, them: 1 } }),
        ).toEqual({ kind: "failed", reason });
      },
    );
  });
});

describe("whisperAppFetch, read by WhisperAPP src/lib/auth/desktop-version.ts", () => {
  test("adds X-App-Version and X-OS-Version and keeps the caller's headers", async () => {
    await desktopFetch()(`${whisperApp.baseUrl}/api/llm/chat`, {
      method: "POST",
      headers: { "X-App-Version": "0.0.0", "X-Session-UUID": SESSION_UUID },
    });

    expect(onlyRequestTo("/api/llm/chat").headers).toEqual({
      ...versionHeaders,
      "x-session-uuid": SESSION_UUID,
    });
  });
});
