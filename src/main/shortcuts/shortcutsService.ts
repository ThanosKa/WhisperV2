import type { GlobalShortcut } from 'electron';
import type { AskService } from '../ask/askService';
import type { Direction, Windows } from '../window/windowManager';
import { logger } from '../logger/logger';

// Built like settingsService (see the pattern note there): one object of dependencies in, the
// service's methods out.

const log = logger.child({ module: 'ShortcutsService' });

export type ShortcutsServiceDependencies = {
    /** Electron's `globalShortcut`: the app's keys, taken from every other app while registered. */
    globalShortcut: Pick<GlobalShortcut, 'register' | 'unregisterAll'>;
    windows: Pick<Windows, 'toggleAllVisibility' | 'isVisible' | 'moveStep' | 'moveToEdge' | 'setIgnoreMouseEvents' | 'send' | 'executeJavaScript'>;
    ask: Pick<AskService, 'toggleAskButton'>;
};

export type ShortcutsService = ReturnType<typeof createShortcutsService>;

// The user-facing shortcuts, in the order they are registered. `previousResponse` and
// `nextResponse` are gone: they did nothing, but took Cmd+[ and Cmd+] from other apps.
const KEYBIND_ACTIONS = ['moveUp', 'moveDown', 'moveLeft', 'moveRight', 'toggleVisibility', 'toggleClickThrough', 'nextStep', 'manualScreenshot'] as const;
type KeybindAction = (typeof KEYBIND_ACTIONS)[number];
export type Keybinds = Record<KeybindAction, string>;

// CommandOrControl, for every platform.
const MODIFIER = 'CommandOrControl';
const DEFAULT_KEYBINDS: Keybinds = {
    moveUp: `${MODIFIER}+Up`,
    moveDown: `${MODIFIER}+Down`,
    moveLeft: `${MODIFIER}+Left`,
    moveRight: `${MODIFIER}+Right`,
    toggleVisibility: `${MODIFIER}+\\`,
    toggleClickThrough: `${MODIFIER}+M`,
    nextStep: `${MODIFIER}+Enter`,
    manualScreenshot: `${MODIFIER}+Shift+S`,
};

// Fixed keys that snap the header to a screen edge.
const EDGE_SNAPS: { key: string; direction: Direction }[] = [
    { key: `${MODIFIER}+Shift+Left`, direction: 'left' },
    { key: `${MODIFIER}+Shift+Right`, direction: 'right' },
];

export function createShortcutsService({ globalShortcut, windows, ask }: ShortcutsServiceDependencies) {
    let mouseEventsIgnored = false;
    let allWindowsVisible = true;

    const headerVisible = () => windows.isVisible({ window: 'header' });
    const moveStep = (direction: Direction) => () => {
        if (headerVisible()) windows.moveStep({ direction });
    };

    const actions: Record<KeybindAction, () => void> = {
        moveUp: moveStep('up'),
        moveDown: moveStep('down'),
        moveLeft: moveStep('left'),
        moveRight: moveStep('right'),
        toggleVisibility: () => toggleAllWindowsVisibility(),
        toggleClickThrough: () => {
            mouseEventsIgnored = !mouseEventsIgnored;
            windows.setIgnoreMouseEvents({ window: 'header', ignore: mouseEventsIgnored });
            windows.send({ window: 'header', channel: 'click-through-toggled', args: [mouseEventsIgnored] });
        },
        nextStep: () => void ask.toggleAskButton({ fromShortcut: true }),
        manualScreenshot: () => {
            void windows.executeJavaScript({ window: 'header', code: 'window.captureManualScreenshot && window.captureManualScreenshot();' });
        },
    };

    function register({ action, accelerator, callback }: { action: string; accelerator: string; callback: () => void }) {
        try {
            globalShortcut.register(accelerator, callback);
        } catch (err) {
            log.error({ err, action, accelerator }, 'Failed to register shortcut');
        }
    }

    /** The keybinds the windows show. Always the defaults: they are not stored. */
    function loadKeybinds(): Keybinds {
        return { ...DEFAULT_KEYBINDS };
    }

    /** Registers every shortcut, replacing whatever was registered. */
    function registerShortcuts(): void {
        const keybinds = loadKeybinds();
        globalShortcut.unregisterAll();

        for (const { key, direction } of EDGE_SNAPS) {
            register({
                action: `edge-${direction}`,
                accelerator: key,
                callback: () => {
                    if (headerVisible()) windows.moveToEdge({ direction });
                },
            });
        }
        for (const action of KEYBIND_ACTIONS) register({ action, accelerator: keybinds[action], callback: actions[action] });
        log.info('All shortcuts have been registered');
    }

    // While the windows are hidden, only Show / Hide stays registered.
    function registerToggleVisibilityOnly(): void {
        globalShortcut.unregisterAll();
        register({ action: 'toggleVisibility', accelerator: loadKeybinds().toggleVisibility, callback: actions.toggleVisibility });
        log.info('registerOnlyToggleVisibility, only toggleVisibility shortcut is registered');
    }

    function toggleAllWindowsVisibility(): void {
        allWindowsVisible = !allWindowsVisible;
        windows.toggleAllVisibility({ visible: allWindowsVisible });
        if (allWindowsVisible) registerShortcuts();
        else registerToggleVisibilityOnly();
    }

    function unregisterAll(): void {
        globalShortcut.unregisterAll();
        log.info('All shortcuts have been unregistered');
    }

    return { loadKeybinds, registerShortcuts, toggleAllWindowsVisibility, unregisterAll };
}
