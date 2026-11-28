import { beforeEach, describe, expect, test } from 'vitest';
import { createShortcutsService } from '../../../src/main/shortcuts/shortcutsService';
import { registerShortcutsIpc } from '../../../src/main/shortcuts/shortcutsIpc';
import { electronMock } from '../../setup/electronMocks';
import { channelsRegisteredWith, fromRenderer } from '../../support/fromRenderer';
import { createWindowsRecorder, type WindowsRecorder } from '../../support/windowsRecorder';

// The shortcuts channels, on the real shortcutsService with the `windows` recorder and Electron's
// `globalShortcut` stand-in.

let windows: WindowsRecorder;

beforeEach(() => {
    windows = createWindowsRecorder({ open: ['header'], visible: ['header'] });
    registerShortcutsIpc({
        shortcutsService: createShortcutsService({
            globalShortcut: electronMock.globalShortcut,
            windows,
            ask: { toggleAskButton: async () => undefined },
        }),
    });
});

const invoke = (channel: string, ...args: unknown[]) => fromRenderer({ method: 'handle', channel, args });

describe('registerShortcutsIpc', () => {
    test('registers the two shortcuts channels', () => {
        expect(channelsRegisteredWith('handle').sort()).toEqual(['settings:getCurrentShortcuts', 'shortcut:toggleAllWindowsVisibility']);
        expect(channelsRegisteredWith('on')).toEqual([]);
    });

    test('answers the keybinds the header and Settings windows show', async () => {
        await expect(invoke('settings:getCurrentShortcuts')).resolves.toMatchObject({
            toggleVisibility: 'CommandOrControl+\\',
            nextStep: 'CommandOrControl+Enter',
        });
    });

    test('the Show / Hide button hides every window', async () => {
        await invoke('shortcut:toggleAllWindowsVisibility');

        expect(windows.requests).toEqual([{ method: 'toggleAllVisibility', visible: false }]);
    });

    test('rejects a payload on a channel that takes none', async () => {
        await expect(invoke('shortcut:toggleAllWindowsVisibility', 'extra')).rejects.toThrow(/shortcut:toggleAllWindowsVisibility/);

        expect(windows.requests).toEqual([]);
    });
});
