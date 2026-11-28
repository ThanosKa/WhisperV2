import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFakeElectronWindow, viewOf, type FakeElectronWindow } from '../../support/fakeElectronWindow';

// windowManager is the one module that makes windows, so its tests run it on the Electron stand-in:
// each `new BrowserWindow()` is a fake window that throws like Electron once destroyed.

const display = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1080 } };

describe('windowManager', () => {
    let windowManager: typeof import('../../../src/main/window/windowManager');
    let created: FakeElectronWindow[];

    const windowWithView = (view: string): FakeElectronWindow => {
        const win = created.find(w => viewOf(w) === view);
        if (!win) throw new Error(`no ${view} window was opened`);
        return win;
    };

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.resetModules();
        created = [];
        // resetModules gives the code under test a fresh Electron stand-in; take the same one.
        const { BrowserWindowMock, electronMock } = await import('../../setup/electronMocks');
        BrowserWindowMock.mockImplementation(function BrowserWindow(options?: { show?: boolean }) {
            const win = createFakeElectronWindow(options);
            created.push(win);
            return win;
        });
        BrowserWindowMock.getAllWindows.mockImplementation(() => created);
        electronMock.screen.getPrimaryDisplay.mockImplementation(() => display);
        electronMock.screen.getDisplayNearestPoint.mockImplementation(() => display);
        windowManager = await import('../../../src/main/window/windowManager');
        windowManager.createWindows();
        windowManager.handleHeaderStateChanged('main');
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('quitting during an animation', () => {
        test('a window destroyed during its fade-out does not throw when the fade ends', () => {
            const listen = windowWithView('listen');
            windowManager.setWindowVisibility({ name: 'listen', visible: true });
            vi.advanceTimersByTime(400);
            expect(listen.isVisible()).toBe(true);

            windowManager.setWindowVisibility({ name: 'listen', visible: false });
            vi.advanceTimersByTime(50);
            listen.destroy(); // the app quits mid-fade

            expect(() => vi.advanceTimersByTime(400)).not.toThrow();
        });

        test('a window destroyed while its height animates does not throw when the animation ends', () => {
            const listen = windowWithView('listen');
            windowManager.adjustWindowHeight({ winName: 'listen', targetHeight: 450 });
            vi.advanceTimersByTime(50);
            listen.destroy(); // the app quits mid-animation

            expect(() => vi.advanceTimersByTime(400)).not.toThrow();
        });
    });
});
