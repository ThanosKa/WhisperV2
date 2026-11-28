import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { electronMock } from '../../setup/electronMocks';
import { ipcChannels } from '../../../src/shared/ipc';
import { installFakeElectronWindows, windowWithView, type FakeElectronWindow } from '../../support/fakeElectronWindow';
import { createFakeWhisperApp } from '../../support/fakeWhisperApp';
import Store from 'electron-store';
import { startAuth, type Auth } from '../../../src/main/auth/auth';

type Bridges = {
    featureBridge: { initialize({ auth }: { auth: Auth }): void };
    windowBridge: { initialize(args: { dashboardUrl: () => string | null }): void };
};

let m: Bridges;
let created: FakeElectronWindow[];
let auth: Auth;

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
    windowManager.createWindows();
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
});

afterEach(() => {
    vi.useRealTimers();
});

const initialize = () => {
    m.featureBridge.initialize({ auth });
    m.windowBridge.initialize({ dashboardUrl: () => null });
};

const channelsRegisteredWith = (method: 'handle' | 'on') => electronMock.ipcMain[method].mock.calls.map(([channel]) => channel);

// Calls what the bridge registered for a channel, as Electron would on a renderer's message.
const fromRenderer = ({ method, channel, args }: { method: 'handle' | 'on'; channel: string; args: unknown[] }) => {
    const listener: unknown = electronMock.ipcMain[method].mock.calls.find(([name]) => name === channel)?.[1];
    if (typeof listener !== 'function') throw new Error(`nothing registered on ${channel}`);
    return listener({}, ...args);
};

const header = (): FakeElectronWindow => {
    const [win] = created;
    if (!win) throw new Error('no header window was opened');
    return win;
};

describe('the bridges', () => {
    test('register a handler for every invoke channel in the list, and nothing else', () => {
        initialize();

        expect(channelsRegisteredWith('handle').sort()).toEqual(Object.keys(ipcChannels.invoke).sort());
    });

    test('register a listener for every send channel in the list, and nothing else', () => {
        initialize();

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
