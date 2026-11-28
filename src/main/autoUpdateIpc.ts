import type { Updater } from './autoUpdate';
import type { Windows } from './window/windowManager';
import { handle } from './ipc/typedIpc';
import { errorMessage } from './logger/errors';
import { logger } from './logger/logger';

const log = logger.child({ module: 'AutoUpdateIpc' });

const updatesDisabledInDevelopment = { success: false, error: 'Development mode - updates disabled' } as const;

type AutoUpdateIpcDependencies = {
    updater: Pick<Updater, 'checkForUpdatesAndNotify' | 'quitAndInstall'>;
    windows: Pick<Windows, 'destroyAll'>;
    /** In development the updater neither checks nor installs. */
    isDevelopment: boolean;
};

/** The Settings window's update buttons: check now, and install the downloaded update. */
export function registerAutoUpdateIpc({ updater, windows, isDevelopment }: AutoUpdateIpcDependencies) {
    handle({
        channel: 'app:check-for-updates',
        handler: async () => {
            if (isDevelopment) return updatesDisabledInDevelopment;
            try {
                await updater.checkForUpdatesAndNotify();
                return { success: true };
            } catch (error) {
                log.error({ err: error }, 'Error checking for updates');
                return { success: false, error: errorMessage(error) };
            }
        },
    });

    handle({
        channel: 'app:install-update',
        handler: async () => {
            if (isDevelopment) return updatesDisabledInDevelopment;
            try {
                // Force close all windows to prevent "zombie" processes from blocking quit.
                // destroy() bypasses close event listeners that might prevent quit.
                log.info('Force closing all windows before update install');
                windows.destroyAll();

                // Small delay to ensure windows are fully destroyed
                await new Promise(resolve => setTimeout(resolve, 100));

                // isSilent=false: show normal quit behavior; isForceRunAfter=true: launch the updated app immediately
                log.info('Calling quitAndInstall');
                updater.quitAndInstall(false, true);
                return { success: true };
            } catch (error) {
                log.error({ err: error }, 'Error installing update');
                return { success: false, error: errorMessage(error) };
            }
        },
    });
}
