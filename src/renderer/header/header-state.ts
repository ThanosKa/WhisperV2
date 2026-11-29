import type { SystemPermissions, UserState } from '../../shared/ipcTypes';

// Which of its three states the header window shows, and its size in each, apart from the view.
// The Lit HeaderController made the same choice.

/** The header's three states: the main header, sign-in, and the macOS permission setup. */
export type HeaderKind = 'main' | 'auth' | 'permission';

/**
 * The state the header shows. Sign-in started from the permission setup's Login button opens the
 * sign-in header with sign-in already started (`startLogin`).
 */
export type HeaderView = { kind: 'main' } | { kind: 'auth'; startLogin: boolean } | { kind: 'permission' };

/** The window size main is asked for before each state is shown. */
export const HEADER_WINDOW_SIZES = {
    main: { width: 600, height: 50 },
    auth: { width: 260, height: 50 },
    permission: { width: 950, height: 750 },
} as const satisfies Record<HeaderKind, { width: number; height: number }>;

/** The answer of the permission check, or its failure. */
export type PermissionCheck = { kind: 'checked'; permissions: SystemPermissions } | { kind: 'failed' };

/** A signed-out user signs in; a signed-in user sets up permissions first if macOS needs it. */
export function headerKindFor({ userState, permissions }: { userState: UserState; permissions: PermissionCheck }): HeaderKind {
    if (!userState.isLoggedIn) return 'auth';
    switch (permissions.kind) {
        case 'checked':
            return permissions.permissions.needsSetup ? 'permission' : 'main';
        case 'failed':
            return 'permission';
    }
}
