import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type Store from 'electron-store';
import sqliteClient from '../../../src/main/db/sqliteClient';
import { createSettingsRepository } from '../../../src/main/settings/settingsRepository';
import { createSettingsService } from '../../../src/main/settings/settingsService';
import { registerSettingsIpc } from '../../../src/main/settings/settingsIpc';
import { electronMock } from '../../setup/electronMocks';
import { channelsRegisteredWith, fromRenderer } from '../../support/fromRenderer';
import { createWindowsRecorder } from '../../support/windowsRecorder';

// The Settings window's channels, on the real settingsService over `:memory:` and electron-store.

const { default: RealStore } = await vi.importActual<{ default: typeof Store }>('electron-store');

let storeDir: string;

beforeEach(() => {
    sqliteClient.connect(':memory:');
    sqliteClient.initTables();
    storeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'whisper-settings-ipc-'));
    registerSettingsIpc({
        settingsService: createSettingsService({
            store: new RealStore<Record<string, unknown>>({ name: 'whisper-settings', cwd: storeDir }),
            repository: createSettingsRepository({ db: sqliteClient.getDb() }),
            currentUser: () => ({ kind: 'signedIn', sessionUuid: 'ann-session', profile: { uid: 'ann' } }),
            windows: createWindowsRecorder(),
        }),
    });
});

afterEach(() => {
    sqliteClient.close();
    fs.rmSync(storeDir, { recursive: true, force: true });
});

const invoke = (channel: string, ...args: unknown[]) => fromRenderer({ method: 'handle', channel, args });

describe('registerSettingsIpc', () => {
    test('registers the four Settings channels', () => {
        expect(channelsRegisteredWith('handle').sort()).toEqual([
            'settings:get-app-version',
            'settings:get-auto-update',
            'settings:open-db-path',
            'settings:set-auto-update',
        ]);
        expect(channelsRegisteredWith('on')).toEqual([]);
    });

    test('turning auto-update off is kept for the user', async () => {
        await expect(invoke('settings:get-auto-update')).resolves.toBe(true);

        await expect(invoke('settings:set-auto-update', false)).resolves.toEqual({ success: true });

        await expect(invoke('settings:get-auto-update')).resolves.toBe(false);
    });

    test('rejects an auto-update value that is not a boolean, and keeps the setting', async () => {
        await expect(invoke('settings:set-auto-update', 'no')).rejects.toThrow(/settings:set-auto-update/);

        await expect(invoke('settings:get-auto-update')).resolves.toBe(true);
    });

    test("answers the app's version and opens the database folder", async () => {
        await expect(invoke('settings:get-app-version')).resolves.toBe('1.7.0');

        await expect(invoke('settings:open-db-path')).resolves.toEqual({ success: true });
        expect(electronMock.shell.openPath).toHaveBeenCalledWith('/mock/app/path/userData');
    });
});
