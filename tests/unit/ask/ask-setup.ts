import sqliteClient from "../../../src/main/db/sqlite-client";
import { createRepositories } from "../../../src/main/db/create-repositories";
import {
  createAskService,
  type AskServiceDependencies,
} from "../../../src/main/ask/ask-service";
import type { AskState } from "../../../src/shared/ipc-types";
import type { ScreenshotResult } from "../../../src/main/ask/screen-capture";
import type { CurrentUser } from "../../../src/main/db/current-user";
import type { SessionId } from "../../../src/shared/session-id";
import { createFakeLlm } from "../../support/fake-llm";
import { createWindowsRecorder } from "../../support/windows-recorder";

// Ask as the composition root builds it, at seam 2: the real repositories on SQLite `:memory:`, the
// `windows` recorder (Ask and the header open and visible), the fake `llm`, and stand-ins for what
// cannot run here: Listen (plain state the test sets) and the screen capture.

export const ann: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "ann-session",
  profile: { uid: "ann" },
};

export const SCREENSHOT = "c2NyZWVuc2hvdA==";

export function createAskSetup() {
  sqliteClient.connect(":memory:");
  sqliteClient.initTables();
  const repositories = createRepositories({ db: sqliteClient.getDb() });
  const windows = createWindowsRecorder({ visible: ["ask", "header"] });
  const llm = createFakeLlm();

  // What Listen holds: its transcript, its open session (none until Listen starts), and the
  // analysis preset and its role text.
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
  const screen: { captures: number; result: ScreenshotResult } = {
    captures: 0,
    result: { success: true, base64: SCREENSHOT, width: 640, height: 384 },
  };

  const askService = createAskService({
    repositories,
    llm: llm.llm,
    windows,
    currentUser: () => ann,
    listenHistory,
    captureScreen: async () => {
      screen.captures++;
      return screen.result;
    },
  });

  /** Every state the Ask window was sent, in order. */
  const states = (): AskState[] =>
    windows
      .argsSentTo({ window: "ask", channel: "ask:stateUpdate" })
      .map(([state]) => state);
  const lastState = (): AskState => {
    const state = states().at(-1);
    if (!state) throw new Error("the Ask window was sent no state");
    return state;
  };
  /** The errors the Ask window was sent. */
  const streamErrors = () =>
    windows
      .argsSentTo({ window: "ask", channel: "ask-response-stream-error" })
      .map(([{ error }]) => error);
  /** Ann's sessions, with the messages saved in each. */
  const savedSessions = () =>
    repositories.session.getAllByUserId({ userId: "ann" }).map((session) => ({
      ...session,
      messages: repositories.ask
        .getAllAiMessagesBySessionId(session.id)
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
    streamErrors,
    savedSessions,
  };
}

export const closeAskSetup = () => sqliteClient.close();
