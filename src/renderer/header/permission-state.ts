import type { MediaAccessStatus, PermissionResult, SystemPermissions } from '../../shared/ipcTypes';

// The permission setup's two steps and the button that ends them, apart from the view. The Lit
// PermissionHeader had the same.

/** The first step grants the permissions; the second shows the commands and signs in or continues. */
export type PermissionStep = 'permissions' | 'commands';

export type Grants = Pick<SystemPermissions, 'microphone' | 'screen'>;

export function allGranted({ microphone, screen }: Grants): boolean {
    return microphone === 'granted' && screen === 'granted';
}

/** What the bottom-right button does: go to the commands, sign in, continue to the header, or go back. */
export type PrimaryAction = 'next' | 'login' | 'continue' | 'back-to-permissions';

export function primaryButton({ step, isLoggedIn, allGranted }: { step: PermissionStep; isLoggedIn: boolean; allGranted: boolean }): {
    label: 'Next' | 'Login' | 'Continue';
    disabled: boolean;
    action: PrimaryAction;
} {
    switch (step) {
        case 'permissions':
            return { label: 'Next', disabled: false, action: 'next' };
        case 'commands':
            if (!isLoggedIn) return { label: 'Login', disabled: false, action: 'login' };
            // Disabled until both are granted; a click that still lands goes back to the first step.
            return allGranted
                ? { label: 'Continue', disabled: false, action: 'continue' }
                : { label: 'Continue', disabled: true, action: 'back-to-permissions' };
    }
}

/** A permission macOS has not granted is asked for (the microphone) or opened in System Settings (the screen). */
export function needsRequest({ status }: { status: MediaAccessStatus }): boolean {
    return status !== 'granted';
}

/** Whether the microphone request granted it. (A `granted` status comes only with success.) */
export function microphoneGranted({ result }: { result: PermissionResult }): boolean {
    return result.success;
}
