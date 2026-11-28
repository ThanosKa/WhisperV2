import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { electronMock } from '../../setup/electronMocks';
import { ipcChannels } from '../../../src/shared/ipc';
import { channelsRegisteredWith, fromRenderer } from '../../support/fromRenderer';
import { createWindowsRecorder } from '../../support/windowsRecorder';
import { installFakeElectronWindows, windowWithView, type FakeElectronWindow } from '../../support/fakeElectronWindow';
import { createFakeWhisperApp } from '../../support/fakeWhisperApp';
import Store from 'electron-store';
import { startAuth, type Auth } from '../../../src/main/auth/auth';
import sqliteClient from '../../../src/main/db/sqliteClient';
import { createSettingsRepository } from '../../../src/main/settings/settingsRepository';
import { createSettingsService, type SettingsService } from '../../../src/main/settings/settingsService';
import { registerSettingsIpc } from '../../../src/main/settings/settingsIpc';
import { createShortcutsService } from '../../../src/main/shortcuts/shortcutsService';
import { registerShortcutsIpc } from '../../../src/main/shortcuts/shortcutsIpc';
import { registerAskIpc } from '../../../src/main/ask/askIpc';
import { createAskSetup } from '../ask/askSetup';
import { registerListenIpc } from '../../../src/main/listen/listenIpc';
import { buildListen } from '../../support/listenSetup';

// What is left in the two bridges until ticket 13 moves each channel to its feature's `ipc` module.
// The settings, shortcuts, Ask and Listen channels are tested in their features (settingsIpc,
// shortcutsIpc, askIpc, listenIpc).

type Bridges = {
    featureBridge: typeof import('../../../src/main/bridge/featureBridge').default;
    windowBridge: typeof import('../../../src/main/bridge/windowBridge').default;
};

let m: Bridges;
let created: FakeElectronWindow[];
let auth: Auth;
let settingsService: SettingsService;

// The bridges run on the real window manager, whose windows are the Electron stand-in's fakes.
beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    created = installFakeElectronWindows();
    m = {
        featureBridge: (await import('../../../src/main/bridge/featureBridge')).default,
        windowBridge: (await import('../../../src/main/bridge/windowBridge')).default,
    };
    const windowManager = await import('../../../src/main/window/windowManager');
    windowManager.createWindows({ shortcuts: { registerShortcuts: () => undefined }, ask: { closeIfEmpty: () => undefined } });
    windowManager.handleHeaderStateChanged('main');
    // Signed out: the store (electron-store's stand-in) holds nothing.
    const whisperApp = createFakeWhisperApp();
    auth = await startAuth({
        store: new Store(),
        apiBaseUrl: whisperApp.baseUrl,
        fetch: whisperApp.fetch,
        openBrowser: async () => undefined,
        users: { findOrCreate: () => null },
        sessions: { endAllActiveSessions: () => ({ changes: 0 }) },
    });
    sqliteClient.connect(':memory:');
    sqliteClient.initTables();
    settingsService = createSettingsService({
        store: new Store(),
        repository: createSettingsRepository({ db: sqliteClient.getDb() }),
        currentUser: auth.currentUser,
        windows: createWindowsRecorder(),
    });
});

afterEach(() => {
    vi.useRealTimers();
    sqliteClient.close();
});

const initialize = () => {
    m.featureBridge.initialize({ auth });
    m.windowBridge.initialize({ dashboardUrl: () => null });
};

// Every registration the composition root makes: the bridges and each feature's `ipc` module.
const initializeAll = () => {
    initialize();
    registerSettingsIpc({ settingsService });
    registerShortcutsIpc({
        shortcutsService: createShortcutsService({
            globalShortcut: electronMock.globalShortcut,
            windows: createWindowsRecorder(),
            ask: { toggleAskButton: async () => undefined },
        }),
    });
    registerAskIpc({ askService: createAskSetup().askService });
    // Registering opens no relay connection, so the relay's address is never used.
    const listen = buildListen({ relayUrl: 'ws://127.0.0.1:9' });
    registerListenIpc({ listenService: listen.listenService, settingsService: listen.settingsService });
};

const header = (): FakeElectronWindow => {
    const [win] = created;
    if (!win) throw new Error('no header window was opened');
    return win;
};

describe('the bridges', () => {
    test('leave the settings, shortcuts, Ask and Listen channels to their features', () => {
        initialize();

        expect(channelsRegisteredWith('handle').filter(channel => String(channel).match(/^(settings|shortcut|ask|listen):/))).toEqual([]);
    });

    test('with the feature ipc modules, register a handler for every invoke channel in the list, and nothing else', () => {
        initializeAll();

        expect(channelsRegisteredWith('handle').sort()).toEqual(Object.keys(ipcChannels.invoke).sort());
    });

    test('with the feature ipc modules, register a listener for every send channel in the list, and nothing else', () => {
        initializeAll();

        expect(channelsRegisteredWith('on').sort()).toEqual(Object.keys(ipcChannels.send).sort());
    });

    test('pass the window height the Ask view asks for on to the window layout', async () => {
        initialize();

        await fromRenderer({ method: 'handle', channel: 'adjust-window-height', args: [{ winName: 'ask', height: 420 }] });
        vi.advanceTimersByTime(400);

        expect(windowWithView({ windows: created, view: 'ask' }).getBounds().height).toBe(420);
    });

    test('pass a header drag on as the new position', async () => {
        initialize();

        await fromRenderer({ method: 'handle', channel: 'move-header-to', args: [412, 8] });

        expect(header().getBounds()).toMatchObject({ x: 412, y: 8 });
    });

    test('pass the plan tooltip hover on', () => {
        initialize();
        const plan = windowWithView({ windows: created, view: 'plan' });
        expect(plan.isVisible()).toBe(false);

        fromRenderer({ method: 'on', channel: 'window:showPlanWindow', args: [{ visible: true }] });

        expect(plan.isVisible()).toBe(true);
    });

    test('reject a malformed payload before it reaches the window layout', async () => {
        initialize();
        const ask = windowWithView({ windows: created, view: 'ask' });
        const before = ask.getBounds();

        await expect(
            fromRenderer({ method: 'handle', channel: 'adjust-window-height', args: [{ winName: 'ask', height: 'tall' }] })
        ).rejects.toThrow(/adjust-window-height/);
        vi.advanceTimersByTime(400);

        expect(ask.getBounds()).toEqual(before);
    });
});
