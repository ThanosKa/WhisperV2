import type { DesktopCapturer, Shell, SystemPreferences } from 'electron';
import { logger } from '../logger/logger';
import { errorMessage } from '../logger/errors';
import type { MediaAccessStatus, PermissionResult, SystemPermissions } from '../../shared/ipcTypes';

const log = logger.child({ module: 'Permissions' });

// Only macOS asks the user; elsewhere both count as granted.
const NOT_MAC_PERMISSIONS: SystemPermissions = { microphone: 'granted', screen: 'granted', needsSetup: false };

// Built like settingsService (see the pattern note there): Electron's privacy and shell APIs come in
// as dependencies, so the composition root and the tests hand them over.
export type PermissionServiceDependencies = {
    systemPreferences: Pick<SystemPreferences, 'getMediaAccessStatus' | 'askForMediaAccess'>;
    shell: Pick<Shell, 'openExternal'>;
    desktopCapturer: Pick<DesktopCapturer, 'getSources'>;
    platform: NodeJS.Platform;
};

export type PermissionService = ReturnType<typeof createPermissionService>;

export function createPermissionService({ systemPreferences, shell, desktopCapturer, platform }: PermissionServiceDependencies) {
    const readMacPermissions = (): SystemPermissions => {
        const microphone: MediaAccessStatus = systemPreferences.getMediaAccessStatus('microphone');
        const screen: MediaAccessStatus = systemPreferences.getMediaAccessStatus('screen');
        return { microphone, screen, needsSetup: microphone !== 'granted' || screen !== 'granted' };
    };

    async function checkSystemPermissions(): Promise<SystemPermissions> {
        try {
            const permissions = platform === 'darwin' ? readMacPermissions() : NOT_MAC_PERMISSIONS;

            log.info({ permissions }, 'System permissions status');
            return permissions;
        } catch (err) {
            log.error({ err }, 'Error checking permissions');
            return {
                microphone: 'unknown',
                screen: 'unknown',
                needsSetup: true,
                error: errorMessage(err),
            };
        }
    }

    async function requestMicrophonePermission(): Promise<PermissionResult> {
        if (platform !== 'darwin') {
            return { success: true };
        }

        try {
            const status = systemPreferences.getMediaAccessStatus('microphone');
            log.info({ status }, 'Microphone status');
            if (status === 'granted') {
                return { success: true, status: 'granted' };
            }

            const granted = await systemPreferences.askForMediaAccess('microphone');
            return granted ? { success: true, status: 'granted' } : { success: false, status: 'denied' };
        } catch (err) {
            log.error({ err }, 'Error requesting microphone permission');
            return {
                success: false,
                error: errorMessage(err),
            };
        }
    }

    async function openSystemPreferences(section: string): Promise<PermissionResult> {
        if (platform !== 'darwin') {
            return { success: false, error: 'Not supported on this platform' };
        }

        try {
            if (section === 'screen-recording') {
                try {
                    log.info('Triggering screen capture request to register app');
                    await desktopCapturer.getSources({
                        types: ['screen'],
                        thumbnailSize: { width: 1, height: 1 },
                    });
                    log.info('App registered for screen recording');
                } catch (captureError) {
                    log.info({ error: errorMessage(captureError) }, 'Screen capture request triggered (expected to fail)');
                }

                // Open macOS System Settings directly to Screen Recording privacy pane
                await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
            }
            return { success: true };
        } catch (err) {
            log.error({ err, section }, 'Error opening system preferences');
            return { success: false, error: errorMessage(err) };
        }
    }

    return { checkSystemPermissions, requestMicrophonePermission, openSystemPreferences };
}
