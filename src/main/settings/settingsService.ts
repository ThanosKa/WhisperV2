import type Store from 'electron-store';
import { z } from 'zod';
import { userIdOf, type ReadCurrentUser } from '../db/currentUser';
import type { Windows, WindowName } from '../window/windowManager';
import { errorMessage } from '../logger/errors';
import { logger } from '../logger/logger';
import type { EventArgs } from '../../shared/ipc';
import type { Keybinds, Outcome } from '../../shared/ipcTypes';
import type { ResolvedPreset } from '../../shared/preset';
import type { createSettingsRepository } from './settingsRepository';

// The pattern every feature follows (tickets 06-08 and 13 copy it):
// - `createXService(dependencies)` takes one object and returns the service's public methods. It
//   imports no other service, no `auth`, no `windowManager` and no module-level singleton: each
//   comes in as a dependency, typed from what it stands for (`Pick`, `ReturnType`, `ReadCurrentUser`).
// - `type XService = ReturnType<typeof createXService>` is the one type callers in main use. The
//   IPC list's results and payloads are its own types (src/shared/ipcTypes.ts), which the service
//   implements.
// - `registerXIpc({ xService })`, in the feature's `xIpc.ts`, registers the feature's channels.
// - The composition root (src/main/index.ts) builds each service in dependency order, then calls
//   `registerIpc` (src/main/registerIpc.ts), which calls each `registerXIpc`. It is the only file
//   that knows every service.

const log = logger.child({ module: 'SettingsService' });

export type SettingsServiceDependencies = {
    /** The `whisper-settings` electron-store: each user's settings under `users.<uid>`. */
    store: Pick<Store<Record<string, unknown>>, 'get' | 'set'>;
    repository: ReturnType<typeof createSettingsRepository>;
    currentUser: ReadCurrentUser;
    windows: Pick<Windows, 'send' | 'isOpen' | 'isVisible'>;
};

export type SettingsService = ReturnType<typeof createSettingsService>;

// What the store holds under `users.<uid>`: the user's own settings. Any key is allowed, and
// `getSettings` fills in the defaults below.
const StoredSettingsSchema = z.record(z.string(), z.unknown());

// There is no 'main' window: the old list named one, and nothing matched it.
const NOTIFIED_WINDOWS: WindowName[] = ['settings', 'listen'];
// One notice per burst of changes (ms).
const NOTICE_DEBOUNCE_MS = 300;

// The events this service sends to the settings and listen windows
type SettingsEvent = 'settings-updated' | 'presets-updated';

// The app's keybinds, kept in the defaults as before. Nothing reads them from the settings: the
// shortcuts come from shortcutsService, whose accelerators differ (`CommandOrControl`).
const DEFAULT_KEYBINDS = {
    moveUp: 'Cmd+Up',
    moveDown: 'Cmd+Down',
    moveLeft: 'Cmd+Left',
    moveRight: 'Cmd+Right',
    toggleVisibility: 'Cmd+\\',
    toggleClickThrough: 'Cmd+M',
    nextStep: 'Cmd+Enter',
    manualScreenshot: 'Cmd+Shift+S',
} satisfies Keybinds;

const DEFAULT_ANALYSIS_PRESET_ID = 'meetings';

function getDefaultSettings() {
    return {
        profile: 'school',
        language: 'en',
        screenshotInterval: '5000',
        imageQuality: '0.8',
        layoutMode: 'stacked',
        keybinds: DEFAULT_KEYBINDS,
        throttleTokens: 500,
        maxTokens: 2000,
        throttlePercent: 80,
        backgroundTransparency: 0.5,
        fontSize: 14,
        contentProtection: true,
        analysisPresetId: DEFAULT_ANALYSIS_PRESET_ID,
    };
}

// The user's settings over the defaults. Main reads one of them, the analysis preset (`null` when
// cleared); the rest pass through untyped, as the store holds them. A stored preset that is not
// text reads as the default.
const SettingsSchema = z.looseObject({
    analysisPresetId: z.string().nullable().catch(DEFAULT_ANALYSIS_PRESET_ID),
});

export type Settings = z.infer<typeof SettingsSchema>;

const userSettingsKey = (uid: string | null) => (uid ? `users.${uid}` : 'users.default');

export function createSettingsService({ store, repository, currentUser, windows }: SettingsServiceDependencies) {
    const pendingNotices = new Map<SettingsEvent, ReturnType<typeof setTimeout>>();

    // The open Settings window, and the Listen window while it is visible.
    const windowsToNotify = (): WindowName[] =>
        NOTIFIED_WINDOWS.filter(window => windows.isOpen({ window }) && (window === 'settings' || windows.isVisible({ window })));

    function sendNow<C extends SettingsEvent>({ event, args }: { event: C; args: EventArgs[C] }) {
        const targets = windowsToNotify();
        if (targets.length === 0) {
            log.info({ event }, 'No relevant windows found for event');
            return;
        }
        log.info({ event, windows: targets.length }, 'Sending event to relevant windows');
        for (const window of targets) windows.send({ window, channel: event, args });
    }

    // Each event waits out a burst of changes and is sent once, with the last payload.
    function notify<C extends SettingsEvent>({ event, args }: { event: C; args: EventArgs[C] }) {
        const pending = pendingNotices.get(event);
        if (pending !== undefined) clearTimeout(pending);
        pendingNotices.set(
            event,
            setTimeout(() => {
                pendingNotices.delete(event);
                sendNow({ event, args });
            }, NOTICE_DEBOUNCE_MS)
        );
    }

    const uid = () => userIdOf(currentUser());

    async function getSettings(): Promise<Settings> {
        try {
            const savedSettings = StoredSettingsSchema.parse(store.get(userSettingsKey(uid()), {}));
            return SettingsSchema.parse({ ...getDefaultSettings(), ...savedSettings });
        } catch (error) {
            log.error({ err: error }, 'Error getting settings from store');
            return SettingsSchema.parse(getDefaultSettings());
        }
    }

    async function saveSettings(settings: Partial<Settings>): Promise<Outcome> {
        try {
            const key = userSettingsKey(uid());
            const newSettings = { ...StoredSettingsSchema.parse(store.get(key, {})), ...settings };
            store.set(key, newSettings);
            notify({ event: 'settings-updated', args: [newSettings] });
            return { success: true };
        } catch (error) {
            log.error({ err: error }, 'Error saving settings to store');
            return { success: false, error: errorMessage(error) };
        }
    }

    async function getPresets(): Promise<ResolvedPreset[]> {
        try {
            return repository.getPresets({ userId: uid() });
        } catch (error) {
            log.error({ err: error }, 'Error getting presets');
            return [];
        }
    }

    async function getAutoUpdateSetting(): Promise<boolean> {
        try {
            return repository.getAutoUpdate({ userId: uid() });
        } catch (error) {
            log.error({ err: error }, 'Error getting auto update setting');
            return true; // Fallback to enabled
        }
    }

    async function setAutoUpdateSetting({ isEnabled }: { isEnabled: boolean }): Promise<Outcome> {
        try {
            repository.setAutoUpdate({ userId: uid(), isEnabled });
            return { success: true };
        } catch (error) {
            log.error({ err: error }, 'Error setting auto update setting');
            return { success: false, error: errorMessage(error) };
        }
    }

    function notifyPresetUpdate({ action, presetId, title = null }: { action: string; presetId: string; title?: string | null }) {
        const data: { action: string; presetId: string; title?: string } = { action, presetId };
        if (title) data.title = title;
        notify({ event: 'presets-updated', args: [data] });
    }

    return { getSettings, saveSettings, getPresets, getAutoUpdateSetting, setAutoUpdateSetting, notifyPresetUpdate };
}
