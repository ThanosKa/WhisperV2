import type { AskServiceDependencies } from "@/main/ask/ask-service";
import type { LlmPayload } from "@/main/llm/llm-client";

type Llm = AskServiceDependencies["llm"];
type Reply = (signal: AbortSignal | undefined) => Promise<Response>;

export const token = (content: string): string =>
  JSON.stringify({ choices: [{ delta: { content } }] });

const RATE_LIMIT_HEADERS = {
  "x-ratelimit-limit": "100",
  "x-ratelimit-used": "10",
  "x-ratelimit-remaining": "90",
};

const encoder = new TextEncoder();
const line = (event: string) => encoder.encode(`data: ${event}\n`);

export type FakeLlm = {
  llm: Llm;
  readonly payloads: LlmPayload[];
  answer(options: { events: string[]; headers?: Record<string, string> }): void;
  answerChunks(options: { chunks: (string | Uint8Array)[] }): void;
  fail(options: { error: Error }): void;
  breakOff(options: { events: string[]; error: Error }): void;
  holdOpen(options: { events: string[] }): void;
};

export function createFakeLlm(): FakeLlm {
  const payloads: LlmPayload[] = [];
  const replies: Reply[] = [];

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
        events.forEach((event) => controller.enqueue(line(event)));
        if (!open) controller.close();
        else
          signal?.addEventListener("abort", () =>
            controller.error(signal.reason),
          );
      },
    });
    return new Response(body, { headers });
  };

  const endAtOnce: Reply = async (signal) =>
    streamed({ events: ["[DONE]"], signal });

  return {
    llm: {
      stream: async ({ payload, signal }) => {
        payloads.push(payload);
        const reply = replies.shift() ?? endAtOnce;
        return reply(signal);
      },
    },
    payloads,
    answer: ({ events, headers }) =>
      void replies.push(async (signal) =>
        streamed({ events, signal, ...(headers ? { headers } : {}) }),
      ),
    answerChunks: ({ chunks }) =>
      void replies.push(async () => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            chunks.forEach((chunk) =>
              controller.enqueue(
                typeof chunk === "string" ? encoder.encode(chunk) : chunk,
              ),
            );
            controller.close();
          },
        });
        return new Response(body, { headers: RATE_LIMIT_HEADERS });
      }),
    fail: ({ error }) =>
      void replies.push(async () => {
        throw error;
      }),
    breakOff: ({ events, error }) =>
      void replies.push(async () => {
        const chunks = events.map(line);
        const body = new ReadableStream<Uint8Array>({
          pull(controller) {
            const chunk = chunks.shift();
            if (chunk) controller.enqueue(chunk);
            else controller.error(error);
          },
        });
        return new Response(body, { headers: RATE_LIMIT_HEADERS });
      }),
    holdOpen: ({ events }) =>
      void replies.push(async (signal) =>
        streamed({ events, signal, open: true }),
      ),
  };
}
