import { z } from 'zod';
import type { EventArgs } from '../../shared/ipc';
import type { UserState } from '../../shared/ipcTypes';

// What the plan window shows: the signed-in user's response quota and meeting-time quota, from
// `get-current-user`, `user-state-changed` and `quota:update`. The window makes no network call.

export type Usage = { plan: string; used: number; remaining: number; limit: number | null };
export type SttUsage = { used: number; limit: number; remaining: number };

export type PlanState =
    | { kind: 'loading'; usage: Usage | null; sttUsage: SttUsage | null }
    | { kind: 'loaded'; usage: Usage | null; sttUsage: SttUsage | null };

export type QuotaUpdate = EventArgs['quota:update'][0];

export const loadingPlanState: PlanState = { kind: 'loading', usage: null, sttUsage: null };

/** The first load found no signed-in user, or a user without a quota. */
export const defaultPlanState: PlanState = {
    kind: 'loaded',
    usage: { plan: 'free', used: 0, remaining: 0, limit: 10 },
    sttUsage: { used: 0, limit: 900, remaining: 900 },
};

const DEFAULT_DAILY_LIMIT = 10;
const DEFAULT_MEETING_SECONDS = 900;

const apiQuotaSchema = z.object({
    used: z.number().optional(),
    remaining: z.number().optional(),
    daily: z.number().optional(),
});
const sttQuotaSchema = z.object({
    audioSecondsUsed: z.number().optional(),
    audioSecondsLimit: z.number().optional(),
    audioSecondsRemaining: z.number().optional(),
});

function usageOf({ plan, apiQuota }: { plan: string; apiQuota: unknown }): Usage | null {
    const parsed = apiQuotaSchema.safeParse(apiQuota);
    if (!parsed.success) return null;
    const { used, remaining, daily } = parsed.data;
    return { plan, used: used || 0, remaining: remaining || 0, limit: daily || (plan === 'pro' ? null : DEFAULT_DAILY_LIMIT) };
}

function sttUsageOf({ sttQuota }: { sttQuota: unknown }): SttUsage | null {
    const parsed = sttQuotaSchema.safeParse(sttQuota);
    if (!parsed.success) return null;
    const { audioSecondsUsed, audioSecondsLimit, audioSecondsRemaining } = parsed.data;
    return { used: audioSecondsUsed || 0, limit: audioSecondsLimit || DEFAULT_MEETING_SECONDS, remaining: audioSecondsRemaining || 0 };
}

/** The state after a user state arrives. A state with no user changes nothing. */
export function applyUserState({ state, userState }: { state: PlanState; userState: UserState }): PlanState {
    const user = userState.currentUser;
    if (!user) return state;
    const usage = user.apiQuota ? usageOf({ plan: user.plan || 'free', apiQuota: user.apiQuota }) : null;
    const sttUsage = user.sttQuota ? sttUsageOf({ sttQuota: user.sttQuota }) : null;
    return { kind: 'loaded', usage: usage ?? state.usage, sttUsage: sttUsage ?? state.sttUsage };
}

/**
 * The state after the first answer of `get-current-user`. A signed-out user, or one with no response
 * quota, gets the defaults (the Lit window then asked the web app for the profile; this one makes no
 * network call). An event that arrived before the answer is newer, so it stays.
 */
export function applyCurrentUser({ state, userState }: { state: PlanState; userState: UserState }): PlanState {
    if (state.kind === 'loaded') return state;
    if (!userState.isLoggedIn) return defaultPlanState;
    const applied = applyUserState({ state, userState });
    return applied.usage ? applied : defaultPlanState;
}

/** The state after main sends fresh numbers (the headers of an Ask stream). An update with no numbers changes nothing. */
export function applyQuotaUpdate({ state, update }: { state: PlanState; update: QuotaUpdate }): PlanState {
    const { limit, used, remaining } = update;
    if (limit === undefined && used === undefined && remaining === undefined) return state;
    const previous = state.usage;
    const next: Usage = {
        // The plan stays (it may be 'ultra'); it is guessed from the limit only when there was none
        plan: previous?.plan || (limit !== undefined && limit >= 1000 ? 'pro' : 'free'),
        limit: limit ?? previous?.limit ?? DEFAULT_DAILY_LIMIT,
        used: used ?? previous?.used ?? 0,
        remaining: remaining ?? (limit !== undefined && used !== undefined ? Math.max(0, limit - used) : (previous?.remaining ?? 0)),
    };
    return { kind: 'loaded', usage: next, sttUsage: state.sttUsage };
}

export type PlanTexts = { kind: 'loading' } | { kind: 'shown'; primary: string; secondary: string | null; meeting: string | null };

const planName = ({ plan }: { plan: string }) =>
    plan
        .split('_')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');

function meetingText({ sttUsage, unlimited }: { sttUsage: SttUsage | null; unlimited: boolean }): string | null {
    if (!sttUsage) return null;
    if (unlimited) return 'Meeting Time: Unlimited';
    const minutes = Math.floor(sttUsage.remaining / 60);
    if (minutes >= 60) return `Meeting Time: ${Math.floor(minutes / 60)}h ${minutes % 60}m remaining`;
    return `Meeting Time: ${minutes}m remaining`;
}

/** The lines the window shows for a state. */
export function planTexts({ state }: { state: PlanState }): PlanTexts {
    if (state.kind === 'loading') return { kind: 'loading' };
    const { usage, sttUsage } = state;
    const plan = (usage?.plan || 'free').toLowerCase();
    const unlimited = plan === 'ultra';
    const meeting = meetingText({ sttUsage, unlimited });
    if (!usage) return { kind: 'shown', primary: 'Free plan: limited responses.', secondary: null, meeting };
    if (unlimited) return { kind: 'shown', primary: 'You have unlimited AI responses', secondary: null, meeting };
    return {
        kind: 'shown',
        primary: `You have ${usage.remaining || 0} responses left.`,
        secondary: `The ${planName({ plan })} plan is limited to ${usage.limit || DEFAULT_DAILY_LIMIT} responses per day.`,
        meeting,
    };
}
