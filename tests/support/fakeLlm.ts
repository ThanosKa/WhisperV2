import type { AskServiceDependencies } from '../../src/main/ask/askService';
import type { LlmPayload } from '../../src/main/llm/llmClient';

// The `llm` dependency in place of WhisperAPP's /api/llm/stream: it keeps each payload it is sent
// and answers with a real `Response` whose body is the server's SSE stream (`data: ...` lines).
// Queue the answers with `answer`, `fail` and `holdOpen`; with nothing queued it answers `[DONE]`.

type Llm = AskServiceDependencies['llm'];
type Reply = (signal: AbortSignal | undefined) => Promise<Response>;

/** One SSE line carrying a piece of the answer. */
export const token = (content: string): string => JSON.stringify({ choices: [{ delta: { content } }] });

const RATE_LIMIT_HEADERS = { 'x-ratelimit-limit': '100', 'x-ratelimit-used': '10', 'x-ratelimit-remaining': '90' };

const encoder = new TextEncoder();
const line = (event: string) => encoder.encode(`data: ${event}\n`);

export type FakeLlm = {
    llm: Llm;
    /** The payloads sent, in order. */
    readonly payloads: LlmPayload[];
    /** The next request is answered with these events, one chunk each, then the stream ends. */
    answer(options: { events: string[]; headers?: Record<string, string> }): void;
    /** The next request fails as a refused request does. */
    fail(options: { error: Error }): void;
    /** The next request streams these events, then stays open until the request is aborted. */
    holdOpen(options: { events: string[] }): void;
};

export function createFakeLlm(): FakeLlm {
    const payloads: LlmPayload[] = [];
    const replies: Reply[] = [];

    // Like `fetch`, an aborted request fails, and aborting ends a body still being read.
    const streamed = ({
        events,
        signal,
        headers = RATE_LIMIT_HEADERS,
        open = false,
    }: {
        events: string[];
        signal: AbortSignal | undefined;
        headers?: Record<string, string>;
        open?: boolean;
    }) => {
        signal?.throwIfAborted();
        const body = new ReadableStream<Uint8Array>({
            start(controller) {
                events.forEach(event => controller.enqueue(line(event)));
                if (!open) controller.close();
                else signal?.addEventListener('abort', () => controller.error(signal.reason));
            },
        });
        return new Response(body, { headers });
    };

    const endAtOnce: Reply = async signal => streamed({ events: ['[DONE]'], signal });

    return {
        llm: {
            stream: async ({ payload, signal }) => {
                payloads.push(payload);
                const reply = replies.shift() ?? endAtOnce;
                return reply(signal);
            },
        },
        payloads,
        answer: ({ events, headers }) => void replies.push(async signal => streamed({ events, signal, ...(headers ? { headers } : {}) })),
        fail: ({ error }) =>
            void replies.push(async () => {
                throw error;
            }),
        holdOpen: ({ events }) => void replies.push(async signal => streamed({ events, signal, open: true })),
    };
}
