import { z } from 'zod';
import type { EventArgs } from '../../shared/ipc';
import type { UserState } from '../../shared/ipcTypes';

// What the main header shows, apart from the view: the Listen button, the plan label, the STT quota
// countdown and the shortcut keys. The Lit MainHeader drew the same.

// ── Listen ───────────────────────────────────────────────────────────────────────────────────────

const ListenStatusSchema = z.enum(['beforeSession', 'inSession', 'paused', 'afterSession']);
/** Where the listen session is, as main reports it on `listen:changeSessionResult`. */
export type ListenStatus = z.infer<typeof ListenStatusSchema>;

/** The status a session change leaves: main's next status on success, before the session otherwise. */
export function listenStatusOf({ result }: { result: EventArgs['listen:changeSessionResult'][0] }): ListenStatus {
    if (!result.success) return 'beforeSession';
    const status = ListenStatusSchema.safeParse(result.nextStatus);
    return status.success ? status.data : 'beforeSession';
}

/** The Listen button's text and name: what a click does now. It is also what the click sends main. */
export function listenButtonText({ status }: { status: ListenStatus }): 'Listen' | 'Stop' | 'Resume' | 'Done' {
    switch (status) {
        case 'beforeSession':
            return 'Listen';
        case 'inSession':
            return 'Stop';
        case 'paused':
            return 'Resume';
        case 'afterSession':
            return 'Done';
    }
}

// ── Plan ─────────────────────────────────────────────────────────────────────────────────────────

type SignedInUser = NonNullable<UserState['currentUser']>;

/** The user's plan; no plan is the free plan. */
export function planOf({ user }: { user: SignedInUser }): string {
    return user.plan || 'free';
}

const PAID_PLAN_LABELS: Record<string, string> = { pro: 'Pro plan', pro_plus: 'Pro Plus plan', ultra: 'Ultra plan' };

export function planLabel({ plan }: { plan: string }): string {
    return PAID_PLAN_LABELS[plan.toLowerCase()] ?? 'Upgrade to Pro';
}

export function planTooltip({ plan, apiQuota }: { plan: string; apiQuota: SignedInUser['apiQuota'] }): string {
    if (Object.hasOwn(PAID_PLAN_LABELS, plan.toLowerCase())) return 'You have unlimited responses.';
    const remaining = apiQuota?.remaining;
    return typeof remaining === 'number' ? `You have ${remaining} free responses left today.` : 'Free plan: limited responses.';
}

const DEFAULT_API_BASE_URL = 'https://www.app-whisper.com';

/** The pricing page the plan label opens, on the free plan only; `null` on any other. */
export function pricingUrl({ plan, apiBaseUrl }: { plan: string; apiBaseUrl: string }): string | null {
    if (plan.toLowerCase() !== 'free') return null;
    return `${(apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/$/, '')}/pricing`;
}

// ── STT quota ────────────────────────────────────────────────────────────────────────────────────

/**
 * Whether Listen can start: the speech-to-text quota is used up until `resetAt` (an ISO time; `null`
 * when main did not say). While it is used up, the Listen button is disabled and counts down.
 */
export type SttQuota = { kind: 'available' } | { kind: 'exceeded'; resetAt: string | null };

/** The quota a profile's `sttQuota` describes, or `undefined` when it has none (the shown quota stays). */
export function sttQuotaOf({ sttQuota }: { sttQuota: SignedInUser['sttQuota'] }): SttQuota | undefined {
    if (!sttQuota) return undefined;
    const remaining = sttQuota.audioSecondsRemaining;
    if (typeof remaining !== 'number' || remaining > 0) return { kind: 'available' };
    const resetAt = sttQuota.resetAt;
    return { kind: 'exceeded', resetAt: typeof resetAt === 'string' && resetAt !== '' ? resetAt : null };
}

/** The time left to the quota reset, as `2hr:3m:9s` (no hours under an hour); `Listen` once it has passed. */
export function countdownText({ resetAt, now }: { resetAt: string | null; now: number }): string {
    if (!resetAt) return 'Listen';
    const remaining = new Date(resetAt).getTime() - now;
    if (remaining <= 0) return 'Listen';

    const seconds = Math.floor((remaining / 1000) % 60);
    const minutes = Math.floor((remaining / (1000 * 60)) % 60);
    const hours = Math.floor(remaining / (1000 * 60 * 60));
    return `${hours > 0 ? `${hours}hr:` : ''}${minutes}m:${seconds}s`;
}

// ── Shortcuts ────────────────────────────────────────────────────────────────────────────────────

/** One key cap: a symbol or name, or the backslash, which the header draws as a slanted stroke. */
export type ShortcutKey = { kind: 'text'; text: string } | { kind: 'backslash' };

const KEY_SYMBOLS: Record<string, string> = {
    Cmd: '⌘',
    Command: '⌘',
    Ctrl: 'Ctrl',
    Control: 'Ctrl',
    Alt: '⌥',
    Option: '⌥',
    Shift: '⇧',
    Enter: '↵',
    Backspace: '⌫',
    Delete: '⌦',
    Tab: '⇥',
    Escape: '⎋',
    Up: '↑',
    Down: '↓',
    Left: '←',
    Right: '→',
};

/** The key caps of an accelerator; none when there is no accelerator. */
export function headerShortcutKeys({ accelerator, isMac }: { accelerator: string | undefined; isMac: boolean }): ShortcutKey[] {
    if (!accelerator) return [];
    return accelerator
        .replace('CommandOrControl', isMac ? 'Cmd' : 'Ctrl')
        .split('+')
        .map(key => (key === '\\' ? { kind: 'backslash' } : { kind: 'text', text: (Object.hasOwn(KEY_SYMBOLS, key) && KEY_SYMBOLS[key]) || key }));
}
