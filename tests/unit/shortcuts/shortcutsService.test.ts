import { beforeEach, describe, expect, test } from 'vitest';
import { createShortcutsService, type ShortcutsServiceDependencies } from '../../../src/main/shortcuts/shortcutsService';
import { createWindowsRecorder, type WindowsRecorder } from '../../support/windowsRecorder';

// shortcutsService with the `windows` recorder (the header open and visible), a stand-in for
// Electron's `globalShortcut` that keeps what is registered and can press a key, and a fake Ask.

type GlobalShortcut = ShortcutsServiceDependencies['globalShortcut'];

function createFakeGlobalShortcut() {
    const registered = new Map<string, () => void>();
    const globalShortcut: GlobalShortcut = {
        register: (accelerator, callback) => {
            registered.set(accelerator, callback);
            return true;
        },
        unregisterAll: () => registered.clear(),
    };
    const press = (accelerator: string) => {
        const callback = registered.get(accelerator);
        if (!callback) throw new Error(`${accelerator} is not registered`);
        callback();
    };
    return { globalShortcut, keys: () => [...registered.keys()].sort(), press };
}

let windows: WindowsRecorder;
let keyboard: ReturnType<typeof createFakeGlobalShortcut>;
let askToggles: (boolean | undefined)[];

const launch = () =>
    createShortcutsService({
        globalShortcut: keyboard.globalShortcut,
        windows,
        ask: {
            toggleAskButton: async (fromShortcut?: boolean) => {
                askToggles.push(fromShortcut);
            },
        },
    });

beforeEach(() => {
    windows = createWindowsRecorder({ open: ['header'], visible: ['header'] });
    keyboard = createFakeGlobalShortcut();
    askToggles = [];
});

const ALL_KEYS = [
    'CommandOrControl+Up',
    'CommandOrControl+Down',
    'CommandOrControl+Left',
    'CommandOrControl+Right',
    'CommandOrControl+\\',
    'CommandOrControl+M',
    'CommandOrControl+Enter',
    'CommandOrControl+Shift+S',
    'CommandOrControl+Shift+Left',
    'CommandOrControl+Shift+Right',
].sort();

describe('shortcutsService', () => {
    test('registers the app shortcuts, and leaves Cmd+[ and Cmd+] to other apps', () => {
        launch().registerShortcuts();

        expect(keyboard.keys()).toEqual(ALL_KEYS);
        expect(keyboard.keys()).not.toContain('CommandOrControl+[');
        expect(keyboard.keys()).not.toContain('CommandOrControl+]');
    });

    test('shows the windows the keybinds they display', () => {
        expect(launch().loadKeybinds()).toEqual({
            moveUp: 'CommandOrControl+Up',
            moveDown: 'CommandOrControl+Down',
            moveLeft: 'CommandOrControl+Left',
            moveRight: 'CommandOrControl+Right',
            toggleVisibility: 'CommandOrControl+\\',
            toggleClickThrough: 'CommandOrControl+M',
            nextStep: 'CommandOrControl+Enter',
            manualScreenshot: 'CommandOrControl+Shift+S',
        });
    });

    test('hiding the windows keeps only Show / Hide, and showing them brings the rest back', () => {
        const shortcutsService = launch();
        shortcutsService.registerShortcuts();

        keyboard.press('CommandOrControl+\\');
        expect(keyboard.keys()).toEqual(['CommandOrControl+\\']);

        keyboard.press('CommandOrControl+\\');
        expect(keyboard.keys()).toEqual(ALL_KEYS);
        expect(windows.requests).toEqual([
            { method: 'toggleAllVisibility', visible: false },
            { method: 'toggleAllVisibility', visible: true },
        ]);
    });

    test('the move keys move the header a step, or snap it to an edge, only while it is visible', () => {
        launch().registerShortcuts();

        keyboard.press('CommandOrControl+Up');
        keyboard.press('CommandOrControl+Shift+Left');
        windows.setVisibility({ window: 'header', visible: false });
        keyboard.press('CommandOrControl+Down');
        keyboard.press('CommandOrControl+Shift+Right');

        expect(windows.requests).toEqual([
            { method: 'moveStep', direction: 'up' },
            { method: 'moveToEdge', direction: 'left' },
            { method: 'setVisibility', window: 'header', visible: false },
        ]);
    });

    test('click-through turns on and off, and tells the header each time', () => {
        launch().registerShortcuts();

        keyboard.press('CommandOrControl+M');
        keyboard.press('CommandOrControl+M');

        expect(windows.requests.filter(request => request.method === 'setIgnoreMouseEvents')).toEqual([
            { method: 'setIgnoreMouseEvents', window: 'header', ignore: true },
            { method: 'setIgnoreMouseEvents', window: 'header', ignore: false },
        ]);
        expect(windows.argsSentTo({ window: 'header', channel: 'click-through-toggled' })).toEqual([[true], [false]]);
    });

    test('Cmd+Enter opens Ask, and the screenshot key asks the header for a capture', () => {
        launch().registerShortcuts();

        keyboard.press('CommandOrControl+Enter');
        keyboard.press('CommandOrControl+Shift+S');

        expect(askToggles).toEqual([true]);
        expect(windows.requests).toContainEqual({
            method: 'executeJavaScript',
            window: 'header',
            code: 'window.captureManualScreenshot && window.captureManualScreenshot();',
        });
    });

    test('a key that fails to register leaves the others registered', () => {
        const register = keyboard.globalShortcut.register;
        keyboard.globalShortcut.register = (accelerator, callback) => {
            if (accelerator === 'CommandOrControl+M') throw new Error('taken');
            return register(accelerator, callback);
        };

        launch().registerShortcuts();

        expect(keyboard.keys()).toEqual(ALL_KEYS.filter(key => key !== 'CommandOrControl+M'));
    });
});
