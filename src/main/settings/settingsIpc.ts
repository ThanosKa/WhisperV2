import { app, shell } from 'electron';
import { handle } from '../ipc/typedIpc';
import { errorMessage } from '../logger/errors';
import { logger } from '../logger/logger';
import type { SettingsService } from './settingsService';

const log = logger.child({ module: 'SettingsIpc' });

/** The Settings window's channels: auto-update, the app version and the database folder. */
export function registerSettingsIpc({ settingsService }: { settingsService: Pick<SettingsService, 'getAutoUpdateSetting' | 'setAutoUpdateSetting'> }) {
    handle({ channel: 'settings:get-auto-update', handler: () => settingsService.getAutoUpdateSetting() });
    handle({ channel: 'settings:set-auto-update', handler: isEnabled => settingsService.setAutoUpdateSetting({ isEnabled }) });
    handle({ channel: 'settings:get-app-version', handler: () => app.getVersion() });
    handle({
        channel: 'settings:open-db-path',
        handler: async () => {
            try {
                const userDataPath = app.getPath('userData');
                await shell.openPath(userDataPath);
                log.info({ userDataPath }, 'Opened DB folder');
                return { success: true };
            } catch (error) {
                log.error({ err: error }, 'Failed to open DB folder');
                return { success: false, error: errorMessage(error) };
            }
        },
    });
}
