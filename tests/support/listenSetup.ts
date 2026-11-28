import Store from 'electron-store';
import { vi } from 'vitest';
import type { CurrentUser } from '../../src/main/db/currentUser';
import { settingsFromUserConfig } from '../../src/main/config/config';
import { createRepositories, type Repositories } from '../../src/main/db/createRepositories';
import sqliteClient from '../../src/main/db/sqliteClient';
import { createListenService, type ListenService } from '../../src/main/listen/listenService';
import { createSttService } from '../../src/main/listen/stt/sttService';
import { createSummaryService } from '../../src/main/listen/summary/summaryService';
import type { LlmClient } from '../../src/main/llm/llmClient';
import { createSettingsService, type SettingsService } from '../../src/main/settings/settingsService';
import type { FakeRelay } from './fakeRelay';
import { createWindowsRecorder, type WindowsRecorder } from './windowsRecorder';

// Listen as the composition root builds it: the real Listen, STT and summary services and the real
// settingsService, on the real repositories over an in-memory SQLite database. Only what cannot run
// here is faked: the STT relay (a local fake, `fakeRelay`), WhisperAPP's LLM route (`chat`), the
// signed-in user, and the windows (the `windows` recorder, header and Listen open).

export const signedIn: CurrentUser = { kind: 'signedIn', sessionUuid: 'desktop-session-uuid', profile: { uid: 'user-1' } };

export type ListenWorld = {
    listenService: ListenService;
    repositories: Repositories;
    settingsService: SettingsService;
    windows: WindowsRecorder;
    chat: ReturnType<typeof vi.fn<LlmClient['chat']>>;
    user: { current: CurrentUser };
    /** Builds a new Listen over the same database, as an app restart after a crash does. */
    restart: () => ListenService;
};

export function openListenDatabase(): Repositories {
    sqliteClient.connect(':memory:');
    sqliteClient.initTables();
    return createRepositories({ db: sqliteClient.getDb() });
}

export function buildListen({ relayUrl }: { relayUrl: string }): ListenWorld {
    const repositories = openListenDatabase();
    const windows = createWindowsRecorder({ open: ['header', 'listen'] });
    const chat = vi.fn<LlmClient['chat']>(async () => ({ content: '{}' }));
    const user = { current: signedIn };
    const currentUser = () => user.current;
    const settingsService = createSettingsService({ store: new Store(), repository: repositories.settings, currentUser, windows });
    const config = settingsFromUserConfig({ userConfig: undefined });

    const build = () =>
        createListenService({
            sttService: createSttService({
                relayUrl,
                maxUtteranceChars: config.maxUtteranceChars,
                languageOverride: undefined,
                systemAudioPath: () => '/no/SystemAudioDump',
                currentUser,
                windows,
            }),
            summaryService: createSummaryService({
                llm: { chat },
                sessions: repositories.session,
                summaries: repositories.summary,
                presets: settingsService,
                windows,
                triggers: config,
            }),
            repositories,
            settings: settingsService,
            llm: { chat },
            windows,
            currentUser,
        });

    return { listenService: build(), repositories, settingsService, windows, chat, user, restart: build };
}

/** Closes every relay socket and waits for the app to see it, so no late close reaches the next test. */
export async function closeRelay({ relay, listenService }: { relay: FakeRelay; listenService: ListenService }): Promise<void> {
    await listenService.stopAudioCapture();
    relay.connections.forEach(connection => connection.terminate());
    await Promise.all(relay.connections.map(connection => connection.closed));
    await new Promise(resolve => setTimeout(resolve, 20));
    relay.connections.length = 0;
}

export const closeListenDatabase = (): void => sqliteClient.close();
