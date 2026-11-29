import { z } from 'zod';
import type { AskState, ScreenshotData } from '../../shared/ipcTypes';

// The Ask window's state, as the Lit AskView kept it. Main sends its state (`ask:stateUpdate`) on
// every change; the window mirrors those fields, overrides a few itself (a send, a stream error, the
// end of the typing), and keeps the thread: every question and answer since the window was last
// closed with its close button.

/** A web page a searched answer cites: its `[n]` markers link to it and its Sources list it. */
const CitationSchema = z.object({ url: z.string().refine(url => URL.canParse(url)), title: z.string() });
export type Citation = z.infer<typeof CitationSchema>;

/** Main's `citations` (unknown on the wire): the list of url and title, leaving out anything else. */
export function parseCitations({ citations }: { citations: unknown }): Citation[] {
    if (!Array.isArray(citations)) return [];
    return citations.flatMap((citation: unknown) => {
        const parsed = CitationSchema.safeParse(citation);
        return parsed.success ? [parsed.data] : [];
    });
}

/**
 * A question, or an answer: `text` is the answer so far, `shown` how much of it is typed out, and
 * `done` once the typing has ended (its copy button shows then).
 */
export type ThreadItem =
    | { kind: 'question'; id: number; text: string; screenshot: ScreenshotData | null }
    | {
          kind: 'answer';
          id: number;
          text: string;
          shown: number;
          done: boolean;
          /** The Sources list, once main has finished a searched answer. */
          sources: Citation[] | null;
          /** What its `[n]` markers link to, once it is typed out. */
          citationLinks: Citation[] | null;
      }
    /** "Interrupted", under the first answer stopped with Escape; the thread shows it once. */
    | { kind: 'interrupted'; id: number };

type Answer = Extract<ThreadItem, { kind: 'answer' }>;

export type AskView = {
    thread: ThreadItem[];
    nextId: number;
    // Main's fields, as the window last set them
    currentQuestion: string;
    currentResponse: string;
    isLoading: boolean;
    isStreaming: boolean;
    interrupted: boolean;
    isSearching: boolean;
    searchCompleted: boolean;
    searchQuery: string | null;
    citations: Citation[];
    showTextInput: boolean;
    /** Every query of the web search, for the search line; kept until the window's next send. */
    searchQueries: string[];
    /** The first 800 ms of a request, when the header says Analyze; `analyzeRun` counts the requests, to restart its timer. */
    isAnalyzing: boolean;
    analyzeRun: number;
    /** The answer being typed out, until its typing ends. */
    activeAnswerId: number | null;
    /** An answer was typed since the window was last closed: a finished answer is not typed again. */
    hasTypedAnswer: boolean;
    /** The typewriter runs: from the first text of an answer until it has shown it all and main has finished. */
    typing: boolean;
    /** Words typed into the active answer, which speed the typing up. */
    wordCount: number;
    /** The question on screen was added by the window's own send, so main's copy of it is not added again. */
    appendedCurrentQuestion: boolean;
    /** The screenshot last seen in main's state, so a new one is told apart from the same one sent again. */
    lastScreenshotTimestamp: number | null;
};

export type AskAction =
    | { kind: 'send'; text: string }
    | { kind: 'main-state'; state: AskState }
    /** The typewriter's tick: the words owed since the last one (`wordsDue`). */
    | { kind: 'type-next'; words: number }
    | { kind: 'analyze-elapsed' }
    /** Escape during an answer: the window marks it interrupted, asks main to stop, then stops the typing. */
    | { kind: 'interrupt-requested' }
    | { kind: 'stop' }
    /** The close button: everything goes, as the window had it when it opened. */
    | { kind: 'close' }
    /** Main's `ask-response-stream-error`, with the text the window shows for it (`streamErrorText`). */
    | { kind: 'stream-error'; text: string };

export const emptyAsk: AskView = {
    thread: [],
    nextId: 1,
    currentQuestion: '',
    currentResponse: '',
    isLoading: false,
    isStreaming: false,
    interrupted: false,
    isSearching: false,
    searchCompleted: false,
    searchQuery: null,
    citations: [],
    showTextInput: true,
    searchQueries: [],
    isAnalyzing: false,
    analyzeRun: 0,
    activeAnswerId: null,
    hasTypedAnswer: false,
    typing: false,
    wordCount: 0,
    appendedCurrentQuestion: false,
    lastScreenshotTimestamp: null,
};

const appendQuestion = ({ state, text, screenshot }: { state: AskView; text: string; screenshot: ScreenshotData | null }): AskView => ({
    ...state,
    thread: [...state.thread, { kind: 'question', id: state.nextId, text, screenshot }],
    nextId: state.nextId + 1,
});

// The screenshot label goes on the last question, once: a question keeps the first screenshot it got.
const withScreenshotOnLastQuestion = ({ state, screenshot }: { state: AskView; screenshot: ScreenshotData }): AskView => {
    const index = state.thread.findLastIndex(item => item.kind === 'question');
    const last = state.thread[index];
    if (last === undefined || last.kind !== 'question' || last.screenshot !== null) return state;
    return { ...state, thread: state.thread.with(index, { ...last, screenshot }) };
};

const BASE_DELAY_MS = 1;

/** The wait before the next word: 1 ms, falling off as the answer grows, so a long answer types fast. */
export function typewriterDelay({ wordIndex }: { wordIndex: number }): number {
    return BASE_DELAY_MS * Math.exp(-wordIndex / 30);
}

// The Lit view typed a word per timer, and the browser runs a chain of short timers every 4 ms at best
const TYPING_INTERVAL_MS = 4;

/**
 * The words a tick types: one, or as many as the Lit view typed in the time since the last tick, so
 * a long answer that takes a while to draw is still typed at the same pace.
 */
export function wordsDue({ elapsedMs }: { elapsedMs: number }): number {
    return Math.max(1, Math.floor(elapsedMs / TYPING_INTERVAL_MS));
}

const activeAnswer = ({ state }: { state: AskView }): Answer | undefined =>
    state.thread.find((item): item is Answer => item.kind === 'answer' && item.id === state.activeAnswerId);

const withActiveAnswer = ({ state, change }: { state: AskView; change: (answer: Answer) => Answer }): AskView => ({
    ...state,
    thread: state.thread.map(item => (item.kind === 'answer' && item.id === state.activeAnswerId ? change(item) : item)),
});

/** Whether the typewriter has a word to type now, or an ending to make: it idles while it waits for main. */
export function isTypingDue({ state }: { state: AskView }): boolean {
    const answer = activeAnswer({ state });
    return state.typing && answer !== undefined && (answer.shown < answer.text.length || !state.isStreaming);
}

/** Every answer in the thread as it shows now: the part typed out so far. */
export function shownAnswers({ state }: { state: AskView }): { id: number; text: string; done: boolean }[] {
    return state.thread.flatMap(item => (item.kind === 'answer' ? [{ id: item.id, text: item.text.slice(0, item.shown), done: item.done }] : []));
}

// The typing ends: the answer is finished, and the next text starts a new one. An interrupted
// answer gets the Interrupted line, unless the thread shows one already.
function stopTyping({ state }: { state: AskView }): AskView {
    const typed = withActiveAnswer({ state, change: answer => ({ ...answer, done: true }) });
    // The markers of every answer not linked yet link to these citations
    const linked =
        typed.citations.length === 0
            ? typed.thread
            : typed.thread.map(item => (item.kind === 'answer' && item.citationLinks === null ? { ...item, citationLinks: typed.citations } : item));
    const finished: AskView = { ...typed, thread: linked, typing: false, isStreaming: false, activeAnswerId: null };
    if (!finished.interrupted || finished.thread.some(item => item.kind === 'interrupted')) return finished;
    return { ...finished, thread: [...finished.thread, { kind: 'interrupted', id: finished.nextId }], nextId: finished.nextId + 1 };
}

function typeNextWord({ state }: { state: AskView }): AskView {
    const answer = activeAnswer({ state });
    if (!state.typing || answer === undefined) return state;
    if (!state.isStreaming && answer.shown >= answer.text.length) return stopTyping({ state });

    const nextSpace = answer.text.indexOf(' ', answer.shown + 1);
    const end = nextSpace === -1 ? answer.text.length : nextSpace;
    const next =
        end > answer.shown ? { ...withActiveAnswer({ state, change: typed => ({ ...typed, shown: end }) }), wordCount: state.wordCount + 1 } : state;
    return end < answer.text.length || next.isStreaming ? next : stopTyping({ state: next });
}

/**
 * What the Lit view's `renderContent` did with the answer after each change: while main streams (or
 * when no answer was typed yet), the text so far goes to the active answer, which is added first if
 * there is none, and the typewriter runs.
 */
function renderAnswer({ state }: { state: AskView }): AskView {
    if (state.currentResponse === '' || !(state.isStreaming || !state.hasTypedAnswer)) return state;
    let next = state;
    if (next.activeAnswerId === null) {
        const answer: Answer = { kind: 'answer', id: next.nextId, text: '', shown: 0, done: false, sources: null, citationLinks: null };
        next = { ...next, thread: [...next.thread, answer], nextId: next.nextId + 1, activeAnswerId: answer.id, hasTypedAnswer: true, wordCount: 0 };
    }
    const text = next.currentResponse;
    return { ...withActiveAnswer({ state: next, change: answer => ({ ...answer, text }) }), typing: true };
}

/**
 * The Sources list goes under the last answer once main has finished it, when the answer is the
 * last thing in the thread (as the Lit view's `:last-of-type` found it).
 */
function attachSources({ state }: { state: AskView }): AskView {
    const last = state.thread.at(-1);
    const waiting = askIndicators({ state });
    if (state.citations.length === 0 || state.isStreaming || state.isSearching || waiting.waiting !== null) return state;
    if (last === undefined || last.kind !== 'answer' || last.sources !== null) return state;
    return { ...state, thread: state.thread.with(-1, { ...last, sources: state.citations }) };
}

/** What the Lit view's `renderContent` did after each change: the answer, then its sources. */
const render = ({ state }: { state: AskView }): AskView => attachSources({ state: renderAnswer({ state }) });

function applyMainState({ state, main }: { state: AskView; main: AskState }): AskView {
    const startedLoading = main.isLoading && !state.isLoading;
    let next: AskView = {
        ...state,
        currentQuestion: main.currentQuestion,
        currentResponse: main.currentResponse,
        isLoading: main.isLoading,
        isStreaming: main.isStreaming,
        interrupted: main.interrupted,
        isSearching: main.isSearching,
        searchCompleted: main.searchCompleted,
        searchQuery: main.searchQuery,
        citations: parseCitations({ citations: main.citations }),
        showTextInput: main.showTextInput,
    };
    const query = main.searchQuery;
    if (main.isSearching && query !== null && query !== '' && !next.searchQueries.includes(query)) {
        next = { ...next, searchQueries: [...next.searchQueries, query] };
    }
    if (startedLoading) next = { ...next, isAnalyzing: true, analyzeRun: next.analyzeRun + 1 };
    const screenshot = main.screenshotData !== null && main.screenshotData.base64 !== '' ? main.screenshotData : null;

    // A new request: its question joins the thread, unless the window's own send added it already
    if (startedLoading && main.currentQuestion !== '') {
        if (next.appendedCurrentQuestion) {
            next = { ...next, appendedCurrentQuestion: false };
            if (screenshot !== null) next = { ...withScreenshotOnLastQuestion({ state: next, screenshot }), lastScreenshotTimestamp: screenshot.timestamp };
        } else {
            next = appendQuestion({ state: next, text: main.currentQuestion, screenshot });
            if (main.screenshotData !== null) next = { ...next, lastScreenshotTimestamp: main.screenshotData.timestamp };
        }
    }

    // A screenshot taken for the question on screen
    if (screenshot !== null && next.lastScreenshotTimestamp !== screenshot.timestamp) {
        next = { ...withScreenshotOnLastQuestion({ state: next, screenshot }), lastScreenshotTimestamp: screenshot.timestamp };
    }
    return next;
}

export function askReducer({ state, action }: { state: AskView; action: AskAction }): AskView {
    switch (action.kind) {
        case 'send': {
            const asked = appendQuestion({ state, text: action.text, screenshot: null });
            return render({
                state: {
                    ...asked,
                    appendedCurrentQuestion: true,
                    isSearching: false,
                    searchCompleted: false,
                    searchQuery: '',
                    searchQueries: [],
                    citations: [],
                    currentResponse: '',
                },
            });
        }
        case 'main-state':
            return render({ state: applyMainState({ state, main: action.state }) });
        case 'type-next': {
            let next = state;
            for (let word = 0; word < action.words && next.typing; word++) next = typeNextWord({ state: next });
            return next;
        }
        case 'analyze-elapsed':
            return render({ state: { ...state, isAnalyzing: false } });
        case 'interrupt-requested':
            return { ...state, interrupted: true };
        case 'stop':
            return stopTyping({ state });
        case 'close':
            return { ...emptyAsk, nextId: state.nextId, analyzeRun: state.analyzeRun };
        case 'stream-error':
            // As the Lit view did: the answer "streams" until main's next state, so Escape interrupts it
            return render({
                state: { ...state, isLoading: false, isStreaming: true, interrupted: false, showTextInput: false, currentResponse: action.text },
            });
    }
}

const DEFAULT_API_BASE_URL = 'https://www.app-whisper.com';

/** The answer shown for a failed request: the daily limit, with a link to the pricing page, or a plain apology. */
export function streamErrorText({ error, apiBaseUrl }: { error: string; apiBaseUrl: string }): string {
    const isQuota = error === 'quota_exceeded' || /429|too many requests/i.test(error);
    if (!isQuota) return 'Something went wrong.';
    const pricingUrl = `${(apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/$/, '')}/pricing`;
    return `**Daily limit reached**\n\nYou've used all your free responses for today.\n\n[Upgrade to Pro](${pricingUrl}) for unlimited responses.`;
}

/** Escape interrupts an answer that main still streams or the window still types. */
export function interruptsOnEscape({ state }: { state: AskView }): boolean {
    return state.isStreaming || state.typing;
}

/** Otherwise Escape closes the window, when it shows no request and no answer. */
export function closesOnEscape({ state }: { state: AskView }): boolean {
    return state.currentResponse === '' && !state.isLoading && !state.isStreaming;
}

// ── What the window shows, read from the state ──────────────────────────────────────────────────

/** Whether there is a request or an answer: the header and the thread show only then. */
export function hasResponse({ state }: { state: AskView }): boolean {
    return state.isLoading || state.currentResponse !== '' || state.isStreaming || state.isSearching;
}

export type AskHeader = { label: 'Searching' | 'Analyze' | 'Thinking' | 'AI Response'; icon: 'globe' | 'brain' | 'sparkles'; pulsing: boolean; dots: boolean };

/** The header's label and icon: the web search, the first 800 ms (Analyze), the wait for the first text (Thinking), then the answer. */
export function askHeader({ state }: { state: AskView }): AskHeader {
    const waitingForText = state.isLoading || (state.isStreaming && state.currentResponse === '');
    const label = state.isSearching && !state.searchCompleted ? 'Searching' : state.isAnalyzing ? 'Analyze' : waitingForText ? 'Thinking' : 'AI Response';
    const icon = state.isSearching ? 'globe' : state.isAnalyzing || waitingForText ? 'brain' : 'sparkles';
    return { label, icon, pulsing: label !== 'AI Response', dots: state.isAnalyzing || waitingForText || state.isSearching };
}

export type SearchStatus = { label: string; query: string; shiny: 'label' | 'query' };

/** The search line: the queries searched for so far, or a plain "Searching the web..." before the first. */
function searchStatus({ state }: { state: AskView }): SearchStatus {
    if (state.searchQueries.length > 0) {
        return {
            label: state.searchQueries.length > 1 ? 'Searching the web for multiple queries' : 'Searching the web for',
            query: ` ${state.searchQueries.join(', ')}`,
            shiny: 'query',
        };
    }
    if (state.searchQuery === null || state.searchQuery === '') return { label: 'Searching the web...', query: '', shiny: 'label' };
    return { label: 'Searching the web for', query: ` ${state.searchQuery}`, shiny: 'query' };
}

/**
 * What the end of the thread shows while the answer has no text yet: the search line, one pulsing
 * dot while main loads, or three dots once it streams.
 */
export function askIndicators({ state }: { state: AskView }): { search: SearchStatus | null; waiting: 'loading' | 'streaming' | null } {
    const noText = state.currentResponse === '' && !state.isSearching;
    return {
        search: state.isSearching ? searchStatus({ state }) : null,
        waiting: state.isLoading && noText ? 'loading' : state.isStreaming && noText ? 'streaming' : null,
    };
}

/** Each answer's Sources and the citations its markers link to (null when it has none). */
export function answerCitations({ state }: { state: AskView }): { id: number; sources: Citation[] | null; links: Citation[] | null }[] {
    return state.thread.flatMap(item => (item.kind === 'answer' ? [{ id: item.id, sources: item.sources, links: item.citationLinks }] : []));
}
