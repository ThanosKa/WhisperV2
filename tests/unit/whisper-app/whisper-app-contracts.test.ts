import Store from "electron-store";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { startAuth } from "@/main/auth/auth";
import type { CurrentUser } from "@/main/auth/current-user";
import { toUserState } from "@/main/auth/user-state";
import {
  createLeaseClient,
  type LeaseId,
} from "@/main/listen/stt/lease-client";
import { createInsightsService } from "@/main/listen/summary/insights-service";
import { createAgentClient } from "@/main/agent/agent-client";
import { createAiSettings } from "@/main/agent/ai-settings";
import { createCredits } from "@/main/credits/credits";
import { createListenAgent } from "@/main/agent/listen-agent";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import { SCREENSHOT, createAskSetup } from "@/tests/unit/ask/ask-setup";
import {
  CLIENT_VERSIONS,
  FAKE_LEASE_KEYS,
  DEFAULT_AI_SETTINGS,
  DEFAULT_CREDITS,
  createFakeWhisperApp,
  type FakeWhisperApp,
  type ReceivedRequest,
} from "@/tests/support/fake-whisper-app";
import {
  SERVER_MESSAGES,
  answer,
  doneEvent,
  errorEvent,
  textEvent,
} from "@/tests/support/agent-events";
import { buildListen, openListenDatabase } from "@/tests/support/listen-setup";
import { madeUpPlan, madeUpProfile } from "@/tests/support/made-up-plan";
import { chosenPreset } from "@/tests/support/chosen-preset";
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
  ...madeUpProfile,
  uid: "user_2abc",
  email: "ann@example.com",
  displayName: "Ann Lee",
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

    test("plan becomes the windows' Plan", async () => {
      const auth = await launch();
      whisperApp.signInInBrowser({
        sessionUuid: SESSION_UUID,
        profile: whisperAppProfile,
      });

      await auth.completeSignIn({ sessionUuid: SESSION_UUID });

      expect(toUserState(auth.currentUser()).currentUser?.plan).toEqual(
        madeUpPlan(),
      );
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

describe("POST /api/agent, WhisperAPP src/app/api/agent/route.ts and src/lib/agent/contract.ts", () => {
  const agentHeaders = (sessionUuid: string) => ({
    ...jsonHeaders,
    accept: "text/event-stream",
    "x-session-uuid": sessionUuid,
  });

  describe("Listen", () => {
    const openDatabases: Array<() => void> = [];
    afterEach(() => {
      for (const close of openDatabases.splice(0)) close();
    });

    const analysisAnswer = (items: string[]) =>
      answer(JSON.stringify({ sections: [{ type: "questions", items }] }));

    const buildInsights = () => {
      const { repositories, close } = openListenDatabase();
      openDatabases.push(close);
      const windows = createWindowsRecorder({ open: ["listen"] });
      const whisperAppClient = {
        apiBaseUrl: whisperApp.baseUrl,
        fetch: desktopFetch(),
        currentUser: () => signedIn,
      };
      const insights = createInsightsService({
        listenAgent: createListenAgent({
          client: createAgentClient(whisperAppClient),
          settings: createAiSettings({ ...whisperAppClient, windows }),
          currentUser: whisperAppClient.currentUser,
        }),
        sessions: repositories.session,
        conversations: repositories.conversations,
        presets: chosenPreset(),
        windows,
        triggers: {
          analysisStep: 2,
          recapStep: 15,
          smartTrigger: { enabled: false },
          questionRound: { minWords: 4, minSecondsApart: 10 },
        },
        now: Date.now,
      });
      return { insights, windows };
    };

    test("an analysis round sends kind listen_analysis with the Listen model, the Preset's role, and the previous items and new lines as one user message, with the session header", async () => {
      const { insights, windows } = buildInsights();
      whisperApp.answerAgentWith({
        chunks: analysisAnswer(["What is the budget?"]),
      });
      whisperApp.answerAgentWith({
        chunks: analysisAnswer(["Who owns the launch?"]),
      });

      for (const [index, text] of [
        "We should plan the launch",
        "The budget is not settled",
        "Then we decide next week",
        "Fine, I will draft it",
      ].entries())
        await insights.hear({
          stream: index % 2 === 0 ? "me" : "them",
          text,
        });

      expect(onlyRequestTo("/api/settings/ai").headers).toEqual({
        ...versionHeaders,
        "x-session-uuid": SESSION_UUID,
      });
      const requests = sentTo("/api/agent");
      expect(
        requests.map(({ method, headers }) => ({ method, headers })),
      ).toEqual([
        { method: "POST", headers: agentHeaders(SESSION_UUID) },
        { method: "POST", headers: agentHeaders(SESSION_UUID) },
      ]);
      const analysis = ({
        previous,
        transcript,
      }: {
        previous: string;
        transcript: string;
      }) => ({
        conversationId: expect.any(String),
        kind: "listen_analysis",
        presetId: "meeting_analysis",
        role: chosenPreset().current().role,
        model: DEFAULT_AI_SETTINGS.listen.model,
        effort: DEFAULT_AI_SETTINGS.listen.effort,
        promptVersion: "listen_analysis-v2",
        messages: [
          {
            role: "user",
            content: `<previous>\n${previous}\n</previous>\n\n<transcription>\n${transcript}\n</transcription>`,
          },
        ],
      });
      expect(requests.map(({ body }) => body)).toEqual([
        analysis({
          previous: "(none)",
          transcript:
            "me: We should plan the launch\nthem: The budget is not settled",
        }),
        analysis({
          previous: "❓ What is the budget?",
          transcript:
            "me: Then we decide next week\nthem: Fine, I will draft it",
        }),
      ]);
      expect(
        windows
          .argsSentTo({ window: "listen", channel: "listen:insights" })
          .map(([update]) => update.actions),
      ).toContainEqual(["❓ Who owns the launch?"]);
    });

    test("the session summary sends kind summary, presetId comprehensive_summary and the transcript", async () => {
      const w = buildListen({
        sonioxUrl: "ws://127.0.0.1:9/unused",
        answerThrough: "whisperApp",
      });
      const sessionId = w.repositories.session.create({
        userId: "user-1",
        type: "listen",
      });
      if (!sessionId) throw new Error("No session created");
      w.repositories.conversations.record.transcript({
        sessionId,
        stream: "me",
        text: "We agreed on the budget",
      });
      w.repositories.conversations.record.transcript({
        sessionId,
        stream: "them",
        text: "And the launch date",
      });
      w.whisperApp.answerAgentWith({
        chunks: answer(
          '```json\n{"title":"Budget review","summary":"Budget agreed.","key_topics":["budget"],"action_items":["Book the launch"]}\n```',
        ),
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
        ({ path }) => path === "/api/agent",
      );
      expect(request).toEqual({
        method: "POST",
        path: "/api/agent",
        headers: agentHeaders("desktop-session-uuid"),
        body: {
          conversationId: expect.any(String),
          kind: "summary",
          presetId: "comprehensive_summary",
          role: null,
          model: DEFAULT_AI_SETTINGS.listen.model,
          effort: DEFAULT_AI_SETTINGS.listen.effort,
          promptVersion: "summary-v2",
          messages: [
            {
              role: "user",
              content:
                "<transcription>\nMe: We agreed on the budget\nThem: And the launch date\n</transcription>",
            },
          ],
        },
      });
      expect(
        w.repositories.conversations.of(sessionId).summary(),
      ).toMatchObject({
        tldr: "Budget agreed.",
        bullet_json: '["budget"]',
        action_json: '["Book the launch"]',
      });
    });
  });

  describe("Ask", () => {
    let ask: ReturnType<typeof createAskSetup>;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(2026, 11, 7, 10));
      ask = createAskSetup();
    });

    afterEach(() => {
      vi.useRealTimers();
      ask.close();
    });

    const typeInAsk = ({
      userPrompt,
      useScreenCapture = false,
    }: {
      userPrompt: string;
      useScreenCapture?: boolean;
    }) => ask.askService.askFromAskWindow({ userPrompt, useScreenCapture });

    const onlyAgentRequest = (): ReceivedRequest => {
      const requests = ask.server.received.filter(
        ({ path }) => path === "/api/agent",
      );
      const [request] = requests;
      if (!request || requests.length > 1)
        throw new Error(`expected one request, got ${requests.length}`);
      return request;
    };

    test("a typed question sends kind ask with the Ask model, the date, the transcript and the question as the chat's first user message", async () => {
      ask.listen.history = ["me: we talked about pricing"];

      await typeInAsk({ userPrompt: "What did we decide?" });

      expect(onlyAgentRequest()).toEqual({
        method: "POST",
        path: "/api/agent",
        headers: agentHeaders("ann-session"),
        body: {
          conversationId: expect.any(String),
          kind: "ask",
          presetId: "whisper",
          role: null,
          model: DEFAULT_AI_SETTINGS.ask.model,
          effort: DEFAULT_AI_SETTINGS.ask.effort,
          promptVersion: "ask-v2",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Current Date: Monday, December 7, 2026\n\n<transcription>\nme: we talked about pricing\n</transcription>\n\nWhat did we decide?",
                },
              ],
            },
          ],
          containerId: null,
        },
      });
    });

    test("a screenshot goes first, as a base64 JPEG image block", async () => {
      await typeInAsk({
        userPrompt: "What is on screen?",
        useScreenCapture: true,
      });

      expect(onlyAgentRequest().body).toMatchObject({
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: "image/jpeg",
                  data: SCREENSHOT,
                },
              },
              {
                type: "text",
                text: expect.stringContaining("What is on screen?"),
              },
            ],
          },
        ],
      });
    });

    test("reads event: and data: lines framed by blank lines, one or several per chunk, and stops at done", async () => {
      ask.answerWith([
        textEvent("Hello"),
        `${textEvent(" wide")}${textEvent(" world")}`,
        doneEvent({
          assistantContent: [{ type: "text", text: "Hello wide world" }],
        }),
        textEvent("!"),
      ]);

      await typeInAsk({ userPrompt: "Say hello" });

      expect(ask.lastTurn().answer).toEqual({
        kind: "done",
        text: "Hello wide world",
        thinking: "",
        thinkingMs: null,
        citations: [],
        steps: [],
      });
    });

    test("thinking_delta carries the thinking text, apart from the answer's text", async () => {
      ask.answerWith([
        "event: thinking\ndata: {}\n\n",
        'event: thinking_delta\ndata: {"delta":"Checking the call."}\n\n',
        textEvent("Yes."),
        doneEvent({ assistantContent: [{ type: "text", text: "Yes." }] }),
      ]);

      await typeInAsk({ userPrompt: "Did they agree?" });

      expect(ask.lastTurn().answer).toEqual({
        kind: "done",
        text: "Yes.",
        thinking: "Checking the call.",
        thinkingMs: expect.any(Number),
        citations: [],
        steps: [],
      });
    });

    test("an event split across two chunks still reaches the answer", async () => {
      const split = textEvent(" world");
      ask.answerWith([
        textEvent("Hello"),
        split.slice(0, 20),
        split.slice(20),
        ...answer().slice(-1),
      ]);

      await typeInAsk({ userPrompt: "Say hello" });

      expect(ask.answerText()).toBe("Hello world");
    });

    test("a Greek character whose UTF-8 bytes are split across two chunks reaches the answer intact", async () => {
      const bytes = new TextEncoder().encode(answer("Γειά").join(""));
      const insideGamma = bytes.indexOf(0xce) + 1;
      ask.server.answerAgentWith({
        chunks: [bytes.slice(0, insideGamma), bytes.slice(insideGamma)],
      });

      await typeInAsk({ userPrompt: "Say hello in Greek" });

      expect(ask.answerText()).toBe("Γειά");
    });

    test("an error event { code, message } fails the answer with WhisperAPP's message and its code", async () => {
      ask.answerWith([textEvent("Half"), errorEvent("out_of_credits")]);

      await typeInAsk({ userPrompt: "Hi" });

      expect(ask.lastTurn().answer).toMatchObject({
        kind: "failed",
        code: "out_of_credits",
        error: SERVER_MESSAGES.out_of_credits,
      });
    });

    test("a session 401 { success: false, error, code } fails the answer as signed out with WhisperAPP's error text", async () => {
      ask.server.answerOnceWith({
        path: "/api/agent",
        status: 401,
        body: {
          success: false,
          error: "Invalid or unauthenticated session",
          code: 401,
        },
      });

      await typeInAsk({ userPrompt: "Hi" });

      expect(ask.lastTurn().answer).toMatchObject({
        kind: "failed",
        code: "signed_out",
        error: "Invalid or unauthenticated session",
      });
    });
  });
});

describe("/api/settings/ai, WhisperAPP src/app/api/settings/ai/route.ts", () => {
  const settings = () =>
    createAiSettings({
      apiBaseUrl: whisperApp.baseUrl,
      fetch: desktopFetch(),
      currentUser: () => signedIn,
      windows: createWindowsRecorder(),
    });

  test("GET sends the session header and reads { success: true, data: { ask, listen, allowedModels } }", async () => {
    await expect(settings().get()).resolves.toEqual({
      kind: "loaded",
      settings: DEFAULT_AI_SETTINGS,
    });
    expect(onlyRequestTo("/api/settings/ai")).toEqual({
      method: "GET",
      path: "/api/settings/ai",
      headers: { ...versionHeaders, "x-session-uuid": SESSION_UUID },
      body: undefined,
    });
  });

  test("PUT sends { ask, listen } as JSON and keeps what WhisperAPP answers", async () => {
    const change = {
      ask: { model: "claude-sonnet-5-6", effort: "high" },
      listen: { model: "claude-haiku-5-5", effort: "low" },
    } as const;

    await expect(settings().set(change)).resolves.toEqual({
      kind: "loaded",
      settings: { ...DEFAULT_AI_SETTINGS, ...change },
    });
    expect(onlyRequestTo("/api/settings/ai")).toEqual({
      method: "PUT",
      path: "/api/settings/ai",
      headers: { ...sessionHeaders },
      body: change,
    });
  });

  test("a 403 { error: 'model_not_allowed' } fails with model_not_allowed", async () => {
    whisperApp.answerOnceWith({
      path: "/api/settings/ai",
      status: 403,
      body: { error: "model_not_allowed" },
    });

    await expect(
      settings().set({
        ask: { model: "claude-fable-5-2", effort: "max" },
        listen: DEFAULT_AI_SETTINGS.listen,
      }),
    ).resolves.toMatchObject({
      kind: "failed",
      failure: { code: "model_not_allowed" },
    });
  });

  test("a session 401 { success: false, error, code } fails as signed out with WhisperAPP's error text", async () => {
    whisperApp.answerOnceWith({
      path: "/api/settings/ai",
      status: 401,
      body: { success: false, error: "Invalid session", code: 401 },
    });

    await expect(settings().get()).resolves.toEqual({
      kind: "failed",
      failure: { code: "signed_out", message: "Invalid session" },
    });
  });
});

describe("GET /api/credits, WhisperAPP src/app/api/credits/route.ts", () => {
  test("sends the session header and reads the whole balance with one line per live grant", async () => {
    const windows = createWindowsRecorder();
    const credits = createCredits({
      apiBaseUrl: whisperApp.baseUrl,
      fetch: desktopFetch(),
      currentUser: () => signedIn,
      windows,
    });

    await credits.refresh();

    expect(onlyRequestTo("/api/credits")).toEqual({
      method: "GET",
      path: "/api/credits",
      headers: { ...versionHeaders, "x-session-uuid": SESSION_UUID },
      body: undefined,
    });
    expect(credits.get()).toEqual({
      balance: DEFAULT_CREDITS.balance,
      grants: DEFAULT_CREDITS.grants.map(
        ({ source, remaining, expiresAt }) => ({
          source,
          remaining,
          expiresAt,
        }),
      ),
    });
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
          quotaStatus: { audioSecondsRemaining: 2400 },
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
            message: "Daily STT limit reached: 2400/2400 seconds",
            resetAt: "2026-12-06T00:00:00.000Z",
            audioSecondsUsed: 2400,
            audioSecondsLimit: 2400,
            audioSecondsRemaining: 0,
          },
        },
        answer: { kind: "quotaExceeded", reason: "daily_limit" },
      },
      {
        refusal: {
          status: 429,
          body: {
            ok: false,
            code: "STT_AUDIO_QUOTA_EXCEEDED",
            reason: "out_of_credits",
            message: "Transcription stopped",
            resetAt: "2026-12-06T00:00:00.000Z",
          },
        },
        answer: { kind: "quotaExceeded", reason: "out_of_credits" },
      },
      {
        refusal: {
          status: 429,
          body: {
            ok: false,
            code: "STT_AUDIO_QUOTA_EXCEEDED",
            reason: "daily_limit",
            message: "Transcription stopped",
            resetAt: "2026-12-06T00:00:00.000Z",
          },
        },
        answer: { kind: "quotaExceeded", reason: "daily_limit" },
      },
      {
        refusal: {
          status: 429,
          body: {
            ok: false,
            code: "STT_AUDIO_QUOTA_EXCEEDED",
            reason: "some_new_reason",
            message: "Transcription stopped",
          },
        },
        answer: { kind: "quotaExceeded", reason: "daily_limit" },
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
    await desktopFetch()(`${whisperApp.baseUrl}/api/settings/ai`, {
      method: "GET",
      headers: { "X-App-Version": "0.0.0", "X-Session-UUID": SESSION_UUID },
    });

    expect(onlyRequestTo("/api/settings/ai").headers).toEqual({
      ...versionHeaders,
      "x-session-uuid": SESSION_UUID,
    });
  });
});
