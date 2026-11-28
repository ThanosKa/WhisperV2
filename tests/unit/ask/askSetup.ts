import sqliteClient from '../../../src/main/db/sqliteClient';
import { createRepositories } from '../../../src/main/db/createRepositories';
import { createAskService, type AskServiceDependencies, type AskState } from '../../../src/main/ask/askService';
import type { ScreenshotResult } from '../../../src/main/ask/screenCapture';
import type { CurrentUser } from '../../../src/main/auth/auth';
import type { SessionId } from '../../../src/shared/sessionId';
import { createFakeLlm } from '../../support/fakeLlm';
import { createWindowsRecorder } from '../../support/windowsRecorder';

// Ask as the composition root builds it, at seam 2: the real repositories on SQLite `:memory:`, the
// `windows` recorder (Ask and the header open and visible), the fake `llm`, and stand-ins for what
// cannot run here: Listen's history and summary (plain state the test sets) and the screen capture.

export const ann: CurrentUser = { kind: 'signedIn', sessionUuid: 'ann-session', profile: { uid: 'ann' } };

export const SCREENSHOT = 'c2NyZWVuc2hvdA==';

type Summary = AskServiceDependencies['summary'];

export function createAskSetup() {
    sqliteClient.connect(':memory:');
    sqliteClient.initTables();
    const repositories = createRepositories({ db: sqliteClient.getDb() });
    const windows = createWindowsRecorder({ visible: ['ask', 'header'] });
    const llm = createFakeLlm();

    // What Listen holds: its transcript and its open session (none until Listen starts).
    const listen: { history: string[]; sessionId: SessionId | null } = { history: [], sessionId: null };
    const listenHistory: AskServiceDependencies['listenHistory'] = {
        getConversationHistory: () => listen.history,
        getCurrentSessionData: () => ({
            sessionId: listen.sessionId,
            conversationHistory: listen.history,
            totalTexts: listen.history.length,
            analysisData: { previousResult: null, history: [], conversationLength: listen.history.length, definedTerms: [], detectedQuestions: [] },
        }),
    };
    const summary: { -readonly [K in keyof Summary]: Summary[K] } = {
        selectedPresetId: null,
        selectedRoleText: '',
        getCurrentContext: () => ({ definedTerms: [], detectedQuestions: [], analysisProfile: null, selectedPresetId: null }),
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
        summary,
        captureScreen: async () => {
            screen.captures++;
            return screen.result;
        },
    });

    /** Every state the Ask window was sent, in order. */
    const states = (): AskState[] => windows.argsSentTo({ window: 'ask', channel: 'ask:stateUpdate' }).map(([state]) => state);
    const lastState = (): AskState => {
        const state = states().at(-1);
        if (!state) throw new Error('the Ask window was sent no state');
        return state;
    };
    /** The errors the Ask window was sent. */
    const streamErrors = () => windows.argsSentTo({ window: 'ask', channel: 'ask-response-stream-error' }).map(([{ error }]) => error);
    /** Ann's sessions, with the messages saved in each. */
    const savedSessions = () =>
        repositories.session.getAllByUserId({ userId: 'ann' }).map(session => ({
            ...session,
            messages: repositories.ask.getAllAiMessagesBySessionId(session.id).map(({ role, content }) => ({ role, content })),
        }));

    return { askService, repositories, windows, llm, listen, summary, screen, states, lastState, streamErrors, savedSessions };
}

export const closeAskSetup = () => sqliteClient.close();
