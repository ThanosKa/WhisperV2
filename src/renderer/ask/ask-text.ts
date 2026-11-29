import type { Citation } from './ask-state';

// The texts and sizes the Ask window works out, as the Lit AskView did.

/** A block of the thread as the copy button reads it: a question, an answer as it shows, or an answer still waiting. */
export type CopyBlock = { kind: 'question'; text: string } | { kind: 'answer'; text: string; sources: Citation[] | null } | { kind: 'waiting' };

const sourcesText = ({ sources }: { sources: readonly Citation[] }): string =>
    sources.length === 0 ? '' : `\n\nSources:${sources.map(({ title, url }) => (title.trim() ? `\n- ${title.trim()}: ${url}` : `\n- ${url}`)).join('')}`;

/**
 * The header copy button's text: every question and answer of the thread, each answer with its
 * sources. With nothing in the thread, main's question and answer and their citations.
 */
export function conversationText({
    blocks,
    currentQuestion,
    currentResponse,
    citations,
}: {
    blocks: CopyBlock[];
    currentQuestion: string;
    currentResponse: string;
    citations: Citation[];
}): string {
    const lines = blocks.flatMap(block => {
        switch (block.kind) {
            case 'question': {
                const text = block.text.trim();
                return text ? [`Question: ${text}`] : [];
            }
            case 'answer': {
                const text = block.text.trim();
                return text ? [`Answer: ${text}${sourcesText({ sources: block.sources ?? [] })}`, ''] : [];
            }
            case 'waiting':
                return ['Answer: ', ''];
        }
    });
    const conversation = lines.join('\n').trim();
    if (conversation !== '') return conversation;
    return `Question: ${currentQuestion}\n\nAnswer: ${currentResponse}${sourcesText({ sources: citations })}`;
}

/** A message's copy button: its text, trimmed, with its sources; nothing for an empty message. */
export function messageCopyText({ text, sources }: { text: string; sources: Citation[] | null }): string | null {
    const trimmed = text.trim();
    return trimmed ? `${trimmed}${sourcesText({ sources: sources ?? [] })}` : null;
}

const QUESTION_LABEL_LENGTH = 30;

/** The question in the header: its first 30 characters. */
export function truncatedQuestion({ question }: { question: string }): string {
    return question.length <= QUESTION_LABEL_LENGTH ? question : `${question.substring(0, QUESTION_LABEL_LENGTH)}...`;
}

/** The label under a question asked with a screenshot: when the screenshot was taken. */
export function screenshotLabel({ timestamp }: { timestamp: number }): string {
    const taken = new Date(timestamp);
    const date = taken.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const time = taken.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `Screenshot • ${date} ${time}`;
}

const MIN_WINDOW_HEIGHT = 50;
const MAX_WINDOW_HEIGHT = 650;
// Room for the panel's border around its content
const BORDER_PADDING = 10;
// The window is this much taller than the content it last fitted
const GROW_TOLERANCE = 4;

/** The window height to ask main for: the content plus 10 px, between 50 and 650. */
export function askWindowHeight({ contentHeight }: { contentHeight: number }): number {
    return Math.min(MAX_WINDOW_HEIGHT, Math.max(MIN_WINDOW_HEIGHT, contentHeight + BORDER_PADDING));
}

/** Whether the panel's new size calls for a taller window: the observer only grows it. */
export function growsWindow({ contentHeight, windowHeight }: { contentHeight: number; windowHeight: number }): boolean {
    return askWindowHeight({ contentHeight }) > windowHeight - GROW_TOLERANCE;
}
