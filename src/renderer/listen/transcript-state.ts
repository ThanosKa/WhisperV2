import type { EventArgs } from '../../shared/ipc';

// The live transcript: what the Lit SttView kept, as a reducer. Main sends partial lines that grow
// (`stt-update`); a speaker has one open partial line, which the next update from them replaces and
// a final update closes.

export type SttUpdate = EventArgs['stt-update'][0];

export type SttMessage = { id: number; speaker: string; text: string; isPartial: boolean; isFinal: boolean };

export type TranscriptState = {
    messages: SttMessage[];
    /** The id of the next new line. A reset keeps counting, so an id is never used twice. */
    nextId: number;
    /** The daily audio limit was reached: the notice replaces the lines until the next session starts. */
    quotaExceeded: boolean;
    /** How many updates added or changed a line, for the window to ask for its height again. */
    updates: number;
};

export const emptyTranscript: TranscriptState = { messages: [], nextId: 0, quotaExceeded: false, updates: 0 };

export type TranscriptAction = { kind: 'update'; update: SttUpdate } | { kind: 'quota-exceeded' } | { kind: 'reset' };

// A stored row of a session being resumed can have no speaker; Lit threw on it and showed nothing.
const FALLBACK_SPEAKER = 'Them';

/** The text of an update without Soniox's markers (`<end>`, `<noise>`, a line that is only a tag). */
function cleanSttText({ text }: { text: string }): string {
    return text
        .replace(/<end>/gi, '')
        .replace(/<noise>/gi, '')
        .replace(/^\s*<[^>]*>\s*$/gm, '')
        .trim();
}

function addUpdate({ state, update }: { state: TranscriptState; update: SttUpdate }): TranscriptState {
    if (update.text === null) return state;
    const text = cleanSttText({ text: update.text });
    if (!text) return state;

    const speaker = update.speaker ?? FALLBACK_SPEAKER;
    const messages = [...state.messages];
    const open = messages.findLastIndex(message => message.speaker === speaker && message.isPartial);
    const existing = messages[open];

    if (update.isPartial || update.isFinal) {
        const isPartial = update.isPartial;
        if (existing === undefined) {
            messages.push({ id: state.nextId, speaker, text, isPartial, isFinal: !isPartial });
            return { ...state, messages, nextId: state.nextId + 1, updates: state.updates + 1 };
        }
        messages[open] = { ...existing, text, isPartial, isFinal: !isPartial };
    }
    return { ...state, messages, updates: state.updates + 1 };
}

export function transcriptReducer({ state, action }: { state: TranscriptState; action: TranscriptAction }): TranscriptState {
    switch (action.kind) {
        case 'update':
            return addUpdate({ state, update: action.update });
        case 'quota-exceeded':
            return { ...state, quotaExceeded: true };
        case 'reset':
            return { ...state, messages: [], quotaExceeded: false };
    }
}

/** The whole transcript as text, for the copy button. */
export function transcriptText({ messages }: { messages: SttMessage[] }): string {
    return messages
        .filter(message => message.text.trim())
        .map(message => `${message.speaker}: ${message.text}`)
        .join('\n');
}

/** The side a line sits on: the user's own on the right. */
export function speakerSide({ speaker }: { speaker: string }): 'me' | 'them' {
    return speaker.toLowerCase() === 'me' ? 'me' : 'them';
}
