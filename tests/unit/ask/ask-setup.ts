import { openDatabase } from "@/main/db/database";
import { createRepositories } from "@/main/db/create-repositories";
import {
  createAskService,
  type AskServiceDependencies,
} from "@/main/ask/ask-service";
import type { AskState, AskTurn } from "@/shared/ask-thread";
import type { ScreenshotResult } from "@/main/ask/screen-capture";
import type { CurrentUser } from "@/main/auth/current-user";
import type { SessionId } from "@/shared/session-id";
import { createAgentClient } from "@/main/agent/agent-client";
import { createAiSettings } from "@/main/agent/ai-settings";
import { createAccountRefresh } from "@/main/credits/account-refresh";
import { createCredits } from "@/main/credits/credits";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import type { AgentRequest } from "@/shared/agent-contract";
import {
  CLIENT_VERSIONS,
  createFakeWhisperApp,
} from "@/tests/support/fake-whisper-app";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

export const ann: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "ann-session",
  profile: { uid: "ann" },
};

export const SCREENSHOT = "c2NyZWVuc2hvdA==";

export function createAskSetup() {
  const db = openDatabase({ path: ":memory:" });
  const repositories = createRepositories({ db });
  const windows = createWindowsRecorder({ visible: ["ask", "header"] });
  const server = createFakeWhisperApp();
  const user: { current: CurrentUser } = { current: ann };
  const currentUser = () => user.current;
  const whisperApp = {
    apiBaseUrl: server.baseUrl,
    fetch: whisperAppFetch({ fetch: server.fetch, versions: CLIENT_VERSIONS }),
    currentUser,
  };
  const aiSettings = createAiSettings({ ...whisperApp, windows });
  const credits = createCredits({ ...whisperApp, windows });
  const account = createAccountRefresh({ credits, aiSettings });

  const listen: {
    history: string[];
    sessionId: SessionId | null;
    presetId: string | null;
    roleText: string;
  } = {
    history: [],
    sessionId: null,
    presetId: null,
    roleText: "",
  };
  const listenHistory: AskServiceDependencies["listenHistory"] = {
    getCurrentSessionData: () => ({
      sessionId: listen.sessionId,
      conversationHistory: listen.history,
      totalTexts: listen.history.length,
      analysisData: {
        previousResult: null,
        history: [],
        conversationLength: listen.history.length,
      },
    }),
    getAnalysisContext: () => ({
      analysisProfile: null,
      selectedPresetId: listen.presetId,
      roleText: listen.roleText,
    }),
  };
  const screen: {
    captures: number;
    result: ScreenshotResult | Promise<ScreenshotResult>;
  } = {
    captures: 0,
    result: { success: true, base64: SCREENSHOT },
  };

  const askService = createAskService({
    repositories,
    agent: createAgentClient({
      ...whisperApp,
      onCredits: credits.afterCall,
      onFailure: account.afterFailure,
    }),
    aiSettings,
    windows,
    currentUser,
    listenHistory,
    captureScreen: async () => {
      screen.captures++;
      return screen.result;
    },
  });

  const states = (): AskState[] =>
    windows
      .argsSentTo({ window: "ask", channel: "ask:state-update" })
      .map(([state]) => state);
  const lastState = (): AskState => {
    const state = states().at(-1);
    if (!state) throw new Error("the Ask window was sent no state");
    return state;
  };
  const lastTurn = (): AskTurn => {
    const turn = lastState().thread.at(-1);
    if (!turn) throw new Error("the Ask window was sent no question");
    return turn;
  };
  const answerText = (): string => {
    const { answer } = lastTurn();
    return "text" in answer ? answer.text : "";
  };
  const sent = (): AgentRequest[] => server.agentRequests();
  const firstSent = (): AgentRequest => {
    const [request] = sent();
    if (!request) throw new Error("nothing was sent to /api/agent");
    return request;
  };
  const lastSent = (): AgentRequest => {
    const request = sent().at(-1);
    if (!request) throw new Error("nothing was sent to /api/agent");
    return request;
  };
  const answerWith = (chunks: string[]) => server.answerAgentWith({ chunks });
  const failures = (): string[] =>
    lastState().thread.flatMap(({ answer }) =>
      answer.kind === "failed" ? [answer.error] : [],
    );
  const savedSessions = () =>
    repositories.session.getAllByUserId({ userId: "ann" }).map((session) => ({
      ...session,
      messages: repositories.conversations
        .of(session.id)
        .askTurns()
        .map(({ role, content }) => ({ role, content })),
    }));

  return {
    askService,
    repositories,
    windows,
    server,
    user,
    aiSettings,
    credits,
    sent,
    firstSent,
    lastSent,
    answerWith,
    listen,
    screen,
    states,
    lastState,
    lastTurn,
    answerText,
    failures,
    savedSessions,
    close: () => db.close(),
  };
}

const DATE_LINE = /^Current Date: [^\n]+\n\n/;

export function lastQuestion(request: AgentRequest): {
  text: string;
  images: number;
} {
  const message = request.messages.findLast(({ role }) => role === "user");
  if (!message) throw new Error("the request has no user message");
  const blocks =
    typeof message.content === "string"
      ? [{ type: "text", text: message.content }]
      : message.content;
  const text = blocks
    .flatMap((block) =>
      block.type === "text" && typeof block.text === "string"
        ? [block.text]
        : [],
    )
    .join("");
  if (!DATE_LINE.test(text))
    throw new Error("the question does not open with the date");
  return {
    text: text.replace(DATE_LINE, ""),
    images: blocks.filter(({ type }) => type === "image").length,
  };
}
