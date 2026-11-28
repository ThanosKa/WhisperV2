import { globalShortcut, screen } from 'electron';
import askService from '../ask/askService';
import { windows, type Direction } from '../window/windowManager';
import { logger } from '../logger/logger';

const log = logger.child({ module: 'ShortcutsService' });

type Keybinds = {
    moveUp: string;
    moveDown: string;
    moveLeft: string;
    moveRight: string;
    toggleVisibility: string;
    toggleClickThrough: string;
    nextStep: string;
    manualScreenshot: string;
    previousResponse: string;
    nextResponse: string;
};

class ShortcutsService {
    private mouseEventsIgnored = false;
    private allWindowVisibility = true;

    getDefaultKeybinds(): Keybinds {
        // Use CommandOrControl for cross-platform compatibility.
        return {
            moveUp: 'CommandOrControl+Up',
            moveDown: 'CommandOrControl+Down',
            moveLeft: 'CommandOrControl+Left',
            moveRight: 'CommandOrControl+Right',
            toggleVisibility: 'CommandOrControl+\\',
            toggleClickThrough: 'CommandOrControl+M',
            nextStep: 'CommandOrControl+Enter',
            manualScreenshot: 'CommandOrControl+Shift+S',
            previousResponse: 'CommandOrControl+[',
            nextResponse: 'CommandOrControl+]',
        };
    }

    async loadKeybinds(): Promise<Keybinds> {
        // Always return default keybinds and don't touch the database.
        return this.getDefaultKeybinds();
    }

    async toggleAllWindowsVisibility() {
        const targetVisibility = !this.allWindowVisibility;
        windows.toggleAllVisibility({ visible: targetVisibility });

        if (this.allWindowVisibility) {
            await this.registerShortcuts(true);
        } else {
            await this.registerShortcuts();
        }

        this.allWindowVisibility = !this.allWindowVisibility;
    }

    async registerShortcuts(registerOnlyToggleVisibility = false) {
        const keybinds = await this.loadKeybinds();
        globalShortcut.unregisterAll();

        const headerVisible = () => windows.isVisible({ window: 'header' });

        if (registerOnlyToggleVisibility) {
            if (keybinds.toggleVisibility) {
                globalShortcut.register(keybinds.toggleVisibility, () => void this.toggleAllWindowsVisibility());
            }
            log.info('registerOnlyToggleVisibility, only toggleVisibility shortcut is registered');
            return;
        }

        // --- Hardcoded shortcuts ---
        // Unified modifier using 'CommandOrControl' for all platforms
        const modifier = 'CommandOrControl';

        // Monitor switching (temporarily disabled to prevent cross-monitor moves)
        const ALLOW_MONITOR_SWITCHING = false;
        if (ALLOW_MONITOR_SWITCHING) {
            const displays = screen.getAllDisplays();
            if (displays.length > 1) {
                displays.forEach((display, index) => {
                    const key = `${modifier}+Shift+${index + 1}`;
                    globalShortcut.register(key, () => windows.moveToDisplay({ displayId: display.id }));
                });
            }
        }

        // Edge snapping
        const edgeDirections: { key: string; direction: Direction }[] = [
            { key: `${modifier}+Shift+Left`, direction: 'left' },
            { key: `${modifier}+Shift+Right`, direction: 'right' },
        ];
        edgeDirections.forEach(({ key, direction }) => {
            globalShortcut.register(key, () => {
                if (headerVisible()) windows.moveToEdge({ direction });
            });
        });

        // --- User-configurable shortcuts ---

        const moveStep = (direction: Direction) => () => {
            if (headerVisible()) windows.moveStep({ direction });
        };

        for (const [action, accelerator] of Object.entries(keybinds)) {
            if (!accelerator) continue;

            let callback: (() => void) | undefined;
            switch (action) {
                case 'toggleVisibility':
                    callback = () => void this.toggleAllWindowsVisibility();
                    break;
                case 'nextStep':
                    callback = () => void askService.toggleAskButton(true);
                    break;
                case 'moveUp':
                    callback = moveStep('up');
                    break;
                case 'moveDown':
                    callback = moveStep('down');
                    break;
                case 'moveLeft':
                    callback = moveStep('left');
                    break;
                case 'moveRight':
                    callback = moveStep('right');
                    break;
                case 'toggleClickThrough':
                    callback = () => {
                        this.mouseEventsIgnored = !this.mouseEventsIgnored;
                        windows.setIgnoreMouseEvents({ window: 'header', ignore: this.mouseEventsIgnored });
                        windows.send({ window: 'header', channel: 'click-through-toggled', args: [this.mouseEventsIgnored] });
                    };
                    break;
                case 'manualScreenshot':
                    callback = () => {
                        void windows.executeJavaScript({
                            window: 'header',
                            code: 'window.captureManualScreenshot && window.captureManualScreenshot();',
                        });
                    };
                    break;
                case 'previousResponse':
                case 'nextResponse':
                    // Their channels had no listener and are deleted. The keys stay registered, so the
                    // app still takes them from other apps as before; 4a-2 decides whether to drop them.
                    callback = () => undefined;
                    break;
            }

            if (callback) {
                try {
                    globalShortcut.register(accelerator, callback);
                } catch (e) {
                    log.error({ err: e, action, accelerator }, 'Failed to register shortcut');
                }
            }
        }
        log.info('All shortcuts have been registered');
    }

    unregisterAll() {
        globalShortcut.unregisterAll();
        log.info('All shortcuts have been unregistered');
    }
}

const shortcutsService = new ShortcutsService();

export default shortcutsService;
