import type { UserState } from '../../shared/ipcTypes';

// What the settings window shows about the account and the shortcuts, apart from the view.

export type Account = { kind: 'signed-out' } | { kind: 'signed-in'; email: string | undefined };

/** The account a user state describes. A signed-in state with no user is still signed in. */
export function accountOf({ userState }: { userState: UserState }): Account {
    if (!userState.isLoggedIn) return { kind: 'signed-out' };
    return { kind: 'signed-in', email: userState.currentUser?.email || undefined };
}

export function accountLabel({ account }: { account: Account }): string {
    switch (account.kind) {
        case 'signed-out':
            return 'Account: Not Logged In';
        case 'signed-in':
            return `Account: ${account.email || 'Logged In'}`;
    }
}

const KEY_SYMBOLS: Record<string, string> = {
    Cmd: '⌘',
    Command: '⌘',
    Ctrl: 'Ctrl',
    Alt: '⌥',
    Shift: '⇧',
    Enter: '↵',
    Up: '↑',
    Down: '↓',
    Left: '←',
    Right: '→',
};

/** The keys of an accelerator as drawn in the window, or `null` when there is none (shown as N/A). */
export function shortcutKeys({ accelerator, isMac }: { accelerator: string | undefined; isMac: boolean }): string[] | null {
    if (!accelerator) return null;
    const processed = accelerator.replace('CommandOrControl', isMac ? 'Cmd' : 'Ctrl');
    // The up-down arrow stands for a pair of keys and is drawn last
    const keys = processed.includes('↕') ? [...processed.replace('↕', '').split('+'), '↕'] : processed.split('+');
    return keys.map(key => KEY_SYMBOLS[key] ?? key);
}
