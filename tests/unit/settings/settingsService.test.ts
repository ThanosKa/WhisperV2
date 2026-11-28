import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type Store from 'electron-store';
import type Database from 'better-sqlite3';
import sqliteClient from '../../../src/main/db/sqliteClient';
import { createSettingsRepository } from '../../../src/main/settings/settingsRepository';
import { createSettingsService } from '../../../src/main/settings/settingsService';
import type { CurrentUser } from '../../../src/main/db/currentUser';
import { createWindowsRecorder, type WindowsRecorder } from '../../support/windowsRecorder';

// settingsService on the real electron-store (in a temporary folder) and the real settings
// repository on SQLite `:memory:`. The windows are the recorder: Settings open but hidden, Listen
// and the header open and visible.

const { default: RealStore } = await vi.importActual<{ default: typeof Store }>('electron-store');

const ann: CurrentUser = { kind: 'signedIn', sessionUuid: 'ann-session', profile: { uid: 'ann' } };
const bob: CurrentUser = { kind: 'signedIn', sessionUuid: 'bob-session', profile: { uid: 'bob' } };

let db: Database.Database;
let storeDir: string;
let windows: WindowsRecorder;
let user: CurrentUser;

beforeEach(() => {
    vi.useFakeTimers();
    sqliteClient.connect(':memory:');
    sqliteClient.initTables();
    db = sqliteClient.getDb();
    storeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'whisper-settings-'));
    windows = createWindowsRecorder({ visible: ['listen', 'header'] });
    user = ann;
});

afterEach(() => {
    vi.useRealTimers();
    sqliteClient.close();
    fs.rmSync(storeDir, { recursive: true, force: true });
});

const store = () => new RealStore<Record<string, unknown>>({ name: 'whisper-settings', cwd: storeDir, defaults: { users: {} } });

/** Builds the service as the composition root does; a second call over the same folder is a restart. */
const launch = ({ settingsStore = store() }: { settingsStore?: Store<Record<string, unknown>> } = {}) =>
    createSettingsService({ store: settingsStore, repository: createSettingsRepository({ db }), currentUser: () => user, windows });

const addCustomPreset = ({ id, uid, title }: { id: string; uid: string; title: string }) =>
    db.prepare("INSERT INTO prompt_presets (id, uid, title, prompt, is_default, append_text) VALUES (?, ?, ?, 'prompt', 0, '')").run(id, uid, title);

describe('settingsService', () => {
    test('gives the defaults when nothing is saved', async () => {
        const settings = await launch().getSettings();

        expect(settings).toMatchObject({ profile: 'school', language: 'en', fontSize: 14, analysisPresetId: 'meetings' });
    });

    test('keeps what a user saves, over the defaults, after a restart', async () => {
        expect(await launch().saveSettings({ profile: 'sales', customField: 'custom-value' })).toEqual({ success: true });

        const settings = await launch().getSettings();

        expect(settings).toMatchObject({ profile: 'sales', customField: 'custom-value', language: 'en' });
    });

    test("keeps each user's settings apart, and the signed-out ones under their own key", async () => {
        const settingsService = launch();
        await settingsService.saveSettings({ fontSize: 16 });
        user = bob;
        await settingsService.saveSettings({ fontSize: 20 });
        user = { kind: 'signedOut' };
        await settingsService.saveSettings({ fontSize: 12 });

        expect(store().get('users')).toEqual({ ann: { fontSize: 16 }, bob: { fontSize: 20 }, default: { fontSize: 12 } });
        user = ann;
        expect((await settingsService.getSettings()).fontSize).toBe(16);
    });

    test('a save merges into what the user saved before', async () => {
        const settingsService = launch();
        await settingsService.saveSettings({ fontSize: 16 });
        await settingsService.saveSettings({ language: 'el' });

        expect(store().get('users.ann')).toEqual({ fontSize: 16, language: 'el' });
    });

    test('gives the defaults when the stored settings are not an object', async () => {
        const settingsStore = store();
        settingsStore.set('users.ann', 'not settings');

        const settings = await launch({ settingsStore }).getSettings();

        expect(settings).toMatchObject({ profile: 'school', language: 'en' });
    });

    test('a saved analysis preset reads back, also when cleared, and one that is not text reads as the default', async () => {
        const settingsService = launch();
        await settingsService.saveSettings({ analysisPresetId: 'sales' });
        expect((await settingsService.getSettings()).analysisPresetId).toBe('sales');

        await settingsService.saveSettings({ analysisPresetId: null });
        expect((await settingsService.getSettings()).analysisPresetId).toBeNull();

        const settingsStore = store();
        settingsStore.set('users.ann', { analysisPresetId: 5, fontSize: 16 });
        expect(await launch({ settingsStore }).getSettings()).toMatchObject({ analysisPresetId: 'meetings', fontSize: 16 });
    });

    test('tells the Settings window and a visible Listen window once the debounce ends, once per burst', async () => {
        const settingsService = launch();
        await settingsService.saveSettings({ fontSize: 17 });
        await settingsService.saveSettings({ fontSize: 18 });
        expect(windows.eventsTo('settings')).toEqual([]);

        vi.advanceTimersByTime(300);

        const updated = ['settings-updated', { fontSize: 18 }];
        expect(windows.eventsTo('settings')).toEqual([updated]);
        expect(windows.eventsTo('listen')).toEqual([updated]);
        expect(windows.eventsTo('header')).toEqual([]);
    });

    test('skips a hidden Listen window', async () => {
        windows.setVisibility({ window: 'listen', visible: false });

        await launch().saveSettings({ fontSize: 18 });
        vi.advanceTimersByTime(300);

        expect(windows.eventsTo('settings')).toHaveLength(1);
        expect(windows.eventsTo('listen')).toEqual([]);
    });

    test("lists the default presets and the signed-in user's own, never another user's", async () => {
        addCustomPreset({ id: 'a1', uid: 'ann', title: 'Ann preset' });
        addCustomPreset({ id: 'b1', uid: 'bob', title: 'Bob preset' });
        const settingsService = launch();

        const titles = (await settingsService.getPresets()).map(preset => preset.title);
        expect(titles).toContain('Ann preset');
        expect(titles).not.toContain('Bob preset');

        user = { kind: 'signedOut' };
        const signedOut = await settingsService.getPresets();
        expect(signedOut.length).toBeGreaterThan(0);
        expect(signedOut.every(preset => preset.is_default === 1)).toBe(true);
    });

    test("keeps each user's auto-update choice, enabled until they turn it off", async () => {
        const settingsService = launch();
        expect(await settingsService.getAutoUpdateSetting()).toBe(true);

        expect(await settingsService.setAutoUpdateSetting({ isEnabled: false })).toEqual({ success: true });

        expect(await settingsService.getAutoUpdateSetting()).toBe(false);
        user = bob;
        expect(await settingsService.getAutoUpdateSetting()).toBe(true);
    });

    test('tells the Settings window about a preset change, with its title only when it has one', () => {
        const settingsService = launch();

        settingsService.notifyPresetUpdate({ action: 'deleted', presetId: 'a1' });
        vi.advanceTimersByTime(300);
        settingsService.notifyPresetUpdate({ action: 'updated', presetId: 'a1', title: 'Renamed' });
        vi.advanceTimersByTime(300);

        expect(windows.eventsTo('settings')).toEqual([
            ['presets-updated', { action: 'deleted', presetId: 'a1' }],
            ['presets-updated', { action: 'updated', presetId: 'a1', title: 'Renamed' }],
        ]);
    });
});
