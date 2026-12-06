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
import { createFakeLlm } from "@/tests/support/fake-llm";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

export const ann: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "ann-session",
  profile: { uid: "ann" },
};

export const SCREENSHOT = "c2NyZWVuc2hvdA==";

export function createAskSetup({
  llm: client,
}: { llm?: AskServiceDependencies["llm"] } = {}) {
  const db = openDatabase({ path: ":memory:" });
  const repositories = createRepositories({ db });
  const windows = createWindowsRecorder({ visible: ["ask", "header"] });
  const llm = createFakeLlm();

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
    getConversationHistory: () => listen.history,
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
    llm: client ?? llm.llm,
    windows,
    currentUser: () => ann,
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
    llm,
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
