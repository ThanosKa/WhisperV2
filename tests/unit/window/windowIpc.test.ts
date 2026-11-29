import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { electronMock } from '../../setup/electronMocks';
import { channelsRegisteredWith, fromRenderer } from '../../support/fromRenderer';
import { installFakeElectronWindows, windowWithView, type FakeElectronWindow } from '../../support/fakeElectronWindow';

// The windows' own channels, on the real window manager, whose windows are the Electron stand-in's fakes.

let created: FakeElectronWindow[];

beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    created = installFakeElectronWindows();
    const windowManager = await import('../../../src/main/window/windowManager');
    windowManager.createWindows({ shortcuts: { registerShortcuts: () => undefined }, ask: { closeIfEmpty: () => undefined } });
    windowManager.handleHeaderStateChanged('main');
    const { registerWindowIpc } = await import('../../../src/main/window/windowIpc');
    registerWindowIpc({ dashboardUrl: 'http://localhost:4321' });
});

afterEach(() => {
    vi.useRealTimers();
});

const header = (): FakeElectronWindow => {
    const [win] = created;
    if (!win) throw new Error('no header window was opened');
    return win;
};

describe('registerWindowIpc', () => {
    test('registers the window channels', () => {
        expect(channelsRegisteredWith('handle').sort()).toEqual([
            'adjust-window-height',
            'get-content-protection-status',
            'get-displays',
            'get-header-position',
            'header:force-show-permission',
            'move-header-to',
            'move-to-display',
            'move-window-step',
            'open-external',
            'open-personalize-page',
            'recovery-toast:show',
            'resize-header-window',
            'toggle-content-protection',
            'window:is-visible',
            'window:set-visibility',
        ]);
        expect(channelsRegisteredWith('on').sort()).toEqual([
            'cancel-hide-plan-window',
            'cancel-hide-screenshot-window',
            'cancel-hide-settings-window',
            'header-animation-finished',
            'header-state-changed',
            'hide-plan-window',
            'hide-screenshot-window',
            'hide-settings-window',
            'show-screenshot-window',
            'show-settings-window',
            'window:showPlanWindow',
        ]);
    });

    test('passes the window height the Ask view asks for on to the window layout', async () => {
        await fromRenderer({ method: 'handle', channel: 'adjust-window-height', args: [{ winName: 'ask', height: 420 }] });
        vi.advanceTimersByTime(400);

        expect(windowWithView({ windows: created, view: 'ask' }).getBounds().height).toBe(420);
    });

    test('passes a header drag on as the new position', async () => {
        await fromRenderer({ method: 'handle', channel: 'move-header-to', args: [412, 8] });

        expect(header().getBounds()).toMatchObject({ x: 412, y: 8 });
    });

    test('passes the plan tooltip hover on', () => {
        const plan = created.find(win => win.loadFile.mock.calls[0]?.[0]?.endsWith('/plan/index.html'));
        if (!plan) throw new Error('no plan window was opened');
        expect(plan.isVisible()).toBe(false);

        fromRenderer({ method: 'on', channel: 'window:showPlanWindow', args: [{ visible: true }] });

        expect(plan.isVisible()).toBe(true);
    });

    test('rejects a malformed payload before it reaches the window layout', async () => {
        const ask = windowWithView({ windows: created, view: 'ask' });
        const before = ask.getBounds();

        await expect(
            fromRenderer({ method: 'handle', channel: 'adjust-window-height', args: [{ winName: 'ask', height: 'tall' }] })
        ).rejects.toThrow(/adjust-window-height/);
        vi.advanceTimersByTime(400);

        expect(ask.getBounds()).toEqual(before);
    });

    test("opens the dashboard's personalize page in the browser", async () => {
        await fromRenderer({ method: 'handle', channel: 'open-personalize-page' });

        expect(electronMock.shell.openExternal).toHaveBeenCalledWith('http://localhost:4321/personalize?desktop=true');
    });
});
