import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { Auth } from '../auth/auth';
import { toUserState } from '../auth/userState';
import permissionService from '../permissions/permissionService';
import { env } from '../config/env';
import { errorMessage } from '../logger/errors';
import { logger } from '../logger/logger';
import { handle } from '../ipc/typedIpc';
import { windows } from '../window/windowManager';

const log = logger.child({ module: 'FeatureBridge' });

const updatesDisabledInDevelopment: { success: false; error: string } = { success: false, error: 'Development mode - updates disabled' };

export default {
    // Receive requests from renderer and forward to services
    // The settings, shortcuts, Ask and Listen channels are registered by their features (settingsIpc,
    // shortcutsIpc, askIpc, listenIpc).
    initialize({ auth }: { auth: Pick<Auth, 'currentUser' | 'startSignIn' | 'signOut'> }) {
        // Permissions
        handle({ channel: 'check-system-permissions', handler: async () => await permissionService.checkSystemPermissions() });
        handle({ channel: 'request-microphone-permission', handler: async () => await permissionService.requestMicrophonePermission() });
        handle({ channel: 'open-system-preferences', handler: async section => await permissionService.openSystemPreferences(section) });

        // User/Auth
        handle({ channel: 'get-current-user', handler: () => toUserState(auth.currentUser()) });
        handle({ channel: 'start-webapp-auth', handler: async () => await auth.startSignIn() });
        // A no-op in main: the renderer resets its own auth state
        handle({ channel: 'reset-auth-state', handler: async () => ({ success: true }) });
        handle({
            channel: 'sign-out',
            handler: async () => {
                await auth.signOut();
                return { success: true };
            },
        });

        // App
        handle({ channel: 'quit-application', handler: () => app.quit() });

        // Auto-update
        handle({
            channel: 'app:check-for-updates',
            handler: async () => {
                try {
                    if (env.NODE_ENV === 'development') return updatesDisabledInDevelopment;
                    await autoUpdater.checkForUpdatesAndNotify();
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
                try {
                    if (env.NODE_ENV === 'development') return updatesDisabledInDevelopment;

                    // Force close all windows to prevent "zombie" processes from blocking quit
                    // Using destroy() bypasses close event listeners that might prevent quit
                    log.info('Force closing all windows before update install');
                    windows.destroyAll();

                    // Small delay to ensure windows are fully destroyed
                    await new Promise(resolve => setTimeout(resolve, 100));

                    // isSilent=false: show normal quit behavior; isForceRunAfter=true: launch the updated app immediately
                    log.info('Calling quitAndInstall');
                    autoUpdater.quitAndInstall(false, true);
                    return { success: true };
                } catch (error) {
                    log.error({ err: error }, 'Error installing update');
                    return { success: false, error: errorMessage(error) };
                }
            },
        });

        // Model providers are server-only; the header still calls this, so it stays a no-op
        handle({ channel: 'model:re-initialize-state', handler: async () => ({ success: true }) });

        log.info('Initialized with core feature handlers');
    },
};
