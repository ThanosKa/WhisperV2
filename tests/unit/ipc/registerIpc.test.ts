import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import Store from 'electron-store';
import { ipcChannels } from '../../../src/shared/ipc';
import { startAuth } from '../../../src/main/auth/auth';
import { desktopCapturer, shell, systemPreferences } from 'electron';
import { createPermissionService } from '../../../src/main/permissions/permissionService';
import { createShortcutsService } from '../../../src/main/shortcuts/shortcutsService';
import { registerIpc } from '../../../src/main/registerIpc';
import sqliteClient from '../../../src/main/db/sqliteClient';
import { electronMock } from '../../setup/electronMocks';
import { channelsRegisteredWith } from '../../support/fromRenderer';
import { createFakeWhisperApp } from '../../support/fakeWhisperApp';
import { buildListen } from '../../support/listenSetup';
import { createWindowsRecorder } from '../../support/windowsRecorder';
import { createAskSetup } from '../ask/askSetup';

// What the composition root registers: every feature's `ipc` module, through `registerIpc`. Each
// feature's channels are tested in its own `ipc` test; this checks that together they cover the list.

beforeEach(async () => {
    const windows = createWindowsRecorder();
    const whisperApp = createFakeWhisperApp();
    const auth = await startAuth({
        store: new Store(),
        apiBaseUrl: whisperApp.baseUrl,
        fetch: whisperApp.fetch,
        openBrowser: async () => undefined,
        users: { findOrCreate: () => null },
        sessions: { endAllActiveSessions: () => ({ changes: 0 }) },
    });
    const { askService } = createAskSetup();
    // Registering opens no relay connection, so the relay's address is never used.
    const { listenService, settingsService } = buildListen({ relayUrl: 'ws://127.0.0.1:9' });

    registerIpc({
        quit: () => undefined,
        auth,
        windows,
        permissionService: createPermissionService({ systemPreferences, shell, desktopCapturer, platform: process.platform }),
        updater: { checkForUpdatesAndNotify: () => Promise.resolve(null), quitAndInstall: () => undefined },
        isDevelopment: false,
        settingsService,
        shortcutsService: createShortcutsService({ globalShortcut: electronMock.globalShortcut, windows, ask: askService }),
        askService,
        listenService,
        dashboardUrl: null,
    });
});

afterEach(() => {
    sqliteClient.close();
});

describe('registerIpc', () => {
    test('registers a handler for every invoke channel in the list, once, and nothing else', () => {
        expect(channelsRegisteredWith('handle').sort()).toEqual(Object.keys(ipcChannels.invoke).sort());
    });

    test('registers a listener for every send channel in the list, once, and nothing else', () => {
        expect(channelsRegisteredWith('on').sort()).toEqual(Object.keys(ipcChannels.send).sort());
    });
});
