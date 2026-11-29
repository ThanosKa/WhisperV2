import type { EventArgs } from '../../shared/ipc';

// The live insights: what the Lit SummaryView kept, as a reducer. Each analysis main sends
// (`summary-update`) is added to the session's history; the lists shown are the whole history
// with no repeats, newest first.

export type Insight = { summary: string[]; actions: string[]; followUps: string[]; presetId: string | null };

export type SummaryState = {
    /** The latest analysis only: what the copy button copies. */
    latest: Insight;
    history: Insight[];
    allSummary: string[];
    allActions: string[];
    allFollowUps: string[];
    /** An analysis, or the placeholder, has come: the fixed questions are offered from then on. */
    hasReceivedFirstText: boolean;
    presetId: string | null;
    /** The id of the wait for the placeholder (0 when none): the window runs a 2 second timer for it. */
    awaiting: number;
    /** How many waits have started, so each one has its own id. */
    waits: number;
};

export type SummaryAction =
    | { kind: 'insight'; payload: Insight }
    | { kind: 'history-synced'; length: number }
    | { kind: 'reset' }
    | { kind: 'await-placeholder' }
    | { kind: 'placeholder-elapsed' };

export const PLACEHOLDER_DELAY_MS = 2000;

const SAY_NEXT = '✨ What should I say next?';
const SUGGEST_FOLLOW_UP = '💬 Suggest follow-up questions';
const DEFAULT_ACTIONS = [SAY_NEXT, SUGGEST_FOLLOW_UP];

const emptyInsight: Insight = { summary: [], actions: [], followUps: [], presetId: null };

export const emptySummary: SummaryState = {
    latest: emptyInsight,
    history: [],
    allSummary: [],
    allActions: [],
    allFollowUps: [],
    hasReceivedFirstText: false,
    presetId: null,
    awaiting: 0,
    waits: 0,
};

const strings = ({ value }: { value: unknown }): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

/** The insight in a `summary-update` payload: its three lists of text, and the preset that made it. */
export function insightOf({ payload }: { payload: EventArgs['summary-update'][0] }): Insight {
    return {
        summary: strings({ value: payload['summary'] }),
        actions: strings({ value: payload['actions'] }),
        followUps: strings({ value: payload['followUps'] }),
        presetId: payload.presetId,
    };
}

// The whole history, each text once, newest first. The fixed questions join the actions once the
// first text is here.
function flatten({ history, hasReceivedFirstText }: { history: Insight[]; hasReceivedFirstText: boolean }) {
    const summary = new Set(history.flatMap(insight => insight.summary));
    const actions = new Set(history.flatMap(insight => insight.actions));
    const followUps = new Set(history.flatMap(insight => insight.followUps));
    if (hasReceivedFirstText) DEFAULT_ACTIONS.forEach(action => actions.add(action));
    return {
        allSummary: [...summary].reverse(),
        allActions: [...actions].reverse(),
        allFollowUps: [...followUps].reverse(),
    };
}

export function summaryReducer({ state, action }: { state: SummaryState; action: SummaryAction }): SummaryState {
    switch (action.kind) {
        case 'insight': {
            const history = [...state.history, action.payload];
            return {
                ...state,
                history,
                latest: action.payload,
                hasReceivedFirstText: true,
                presetId: action.payload.presetId,
                awaiting: 0,
                ...flatten({ history, hasReceivedFirstText: true }),
            };
        }
        case 'history-synced': {
            if (action.length === 0) return state;
            const missing = DEFAULT_ACTIONS.filter(fixed => !state.allActions.includes(fixed));
            return { ...state, hasReceivedFirstText: true, awaiting: 0, allActions: [...state.allActions, ...missing] };
        }
        case 'reset':
            return { ...emptySummary, presetId: state.presetId, waits: state.waits };
        case 'await-placeholder': {
            if (state.hasReceivedFirstText || state.awaiting !== 0) return state;
            return { ...state, waits: state.waits + 1, awaiting: state.waits + 1 };
        }
        case 'placeholder-elapsed': {
            if (state.hasReceivedFirstText) return { ...state, awaiting: 0 };
            return { ...state, awaiting: 0, hasReceivedFirstText: true, ...flatten({ history: state.history, hasReceivedFirstText: true }) };
        }
    }
}

/** Whether the insights have anything to show besides the "Insights will appear here" line. */
export function hasAnyContent({ state }: { state: SummaryState }): boolean {
    return state.allSummary.length > 0 || state.allActions.length > 0 || state.latest.actions.length > 0;
}

/** The questions that are always offered (shown last), and the ones the analysis suggested. */
export function actionLists({ state }: { state: SummaryState }): { fixed: string[]; scrollable: string[] } {
    const isFixed = (action: string) => action.includes('What should I say next') || action.includes('Suggest follow-up') || action.includes('Recap meeting');
    return { fixed: state.allActions.filter(isFixed), scrollable: state.allActions.filter(action => !isFixed(action)) };
}

/** What a suggested question says on screen: a search shows its label, not the query after the pipe. */
export function displayAction({ action }: { action: string }): string {
    return action.includes('Search:') && action.includes('|') ? (action.split('|')[0] ?? action).trim() : action;
}

const PRESET_TITLES: Record<string, string> = {
    sales: 'Sales Insights',
    recruiting: 'Recruiting Insights',
    'customer-support': 'Support Insights',
    school: 'Educational Insights',
};

/** The heading above the insights: from the preset when there is a summary, else guessed from the questions. */
export function insightsTitle({ allSummary, allActions, presetId }: { allSummary: string[]; allActions: string[]; presetId: string | null }): string {
    if (allSummary.length > 0) return PRESET_TITLES[presetId ?? ''] ?? 'Meeting Introduction';
    const mentions = (...words: string[]) => allActions.some(action => words.some(word => action.includes(word)));
    if (mentions('Objection', 'Sales Follow-up', 'Search', 'Define')) return 'Sales Insights';
    if (mentions('Gap', 'Suggested Question', 'Search')) return 'Recruiting Insights';
    if (mentions('Root Cause', 'Troubleshooting Step', 'Search')) return 'Support Insights';
    if (mentions('Clarify', 'Study Question', 'Search')) return 'Educational Insights';
    return 'Summary Insights';
}

/** The latest analysis as text, for the copy button. */
export function summaryText({ latest }: { latest: Insight }): string {
    const sections: string[] = [];
    if (latest.summary.length > 0) sections.push(`Current Summary:\n${latest.summary.map(line => `• ${line}`).join('\n')}`);
    if (latest.actions.length > 0) sections.push(`\nActions:\n${latest.actions.map(line => `▸ ${line}`).join('\n')}`);
    if (latest.followUps.length > 0) sections.push(`\nFollow-Ups:\n${latest.followUps.map(line => `▸ ${line}`).join('\n')}`);
    return sections.join('\n\n').trim();
}
