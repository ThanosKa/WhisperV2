import { z } from "zod";
import type { ReadCurrentUser } from "@/main/auth/current-user";
import { errorMessage } from "@/main/logger/errors";
import type { Fetch } from "@/main/whisper-app/whisper-app-fetch";
import {
  AGENT_EVENT_NAMES,
  AgentEventSchema,
  type AgentContentBlock,
  type AgentEvent,
  type AgentFailure,
  type AgentRequest,
  type ConversationToolCall,
  type CreditsAfterCall,
} from "@/shared/agent-contract";
import { sseEvents } from "./sse-events";

export type AgentProgress = Extract<
  AgentEvent,
  { event: "text" | "thinking" | "thinking_delta" | "server_tool" }
>;

export type AgentCallResult =
  | {
      kind: "tool_call";
      assistantContent: AgentContentBlock[];
      calls: ConversationToolCall[];
      containerId: string | null;
      credits: CreditsAfterCall;
    }
  | {
      kind: "done";
      stopReason: Extract<AgentEvent, { event: "done" }>["data"]["stopReason"];
      assistantContent: AgentContentBlock[];
      containerId: string | null;
      credits: CreditsAfterCall;
    }
  | { kind: "failed"; failure: AgentFailure }
  | { kind: "aborted" };

const ErrorBodySchema = z.object({
  success: z.literal(false),
  error: z.string(),
});

const KNOWN_EVENTS = new Set<string>(AGENT_EVENT_NAMES);

const failed = (failure: AgentFailure): AgentCallResult => ({
  kind: "failed",
  failure,
});

export async function failureOfResponse(
  response: Response,
): Promise<AgentFailure> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = ErrorBodySchema.safeParse(body);
  const message = parsed.success
    ? parsed.data.error
    : `${response.status} ${response.statusText}`;
  return response.status === 401
    ? { code: "signed_out", message }
    : { code: "rejected", message };
}

export function sessionOf(
  currentUser: ReadCurrentUser,
): { kind: "signedIn"; sessionUuid: string } | { kind: "signedOut" } {
  const user = currentUser();
  return user.kind === "signedIn"
    ? { kind: "signedIn", sessionUuid: user.sessionUuid }
    : { kind: "signedOut" };
}

export const SIGNED_OUT: AgentFailure = {
  code: "signed_out",
  message: "Sign in to use Whisper.",
};

function parseEvent({
  event,
  data,
}: {
  event: string;
  data: string;
}): AgentEvent | null {
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return null;
  }
  const parsed = AgentEventSchema.safeParse({ event, data: json });
  return parsed.success ? parsed.data : null;
}

const credits = ({
  creditsCharged,
  chargedMc,
  balance,
  balanceMc,
}: CreditsAfterCall): CreditsAfterCall => ({
  creditsCharged,
  chargedMc,
  balance,
  balanceMc,
});

export type AgentClient = ReturnType<typeof createAgentClient>;

export function createAgentClient({
  apiBaseUrl,
  fetch,
  currentUser,
  onCredits = () => {},
  onFailure = () => {},
}: {
  apiBaseUrl: string;
  fetch: Fetch;
  currentUser: ReadCurrentUser;
  onCredits?: (credits: CreditsAfterCall) => void;
  onFailure?: (failure: AgentFailure) => void;
}) {
  async function readStream({
    body,
    signal,
    onEvent,
  }: {
    body: ReadableStream<Uint8Array>;
    signal: AbortSignal;
    onEvent: (event: AgentProgress) => void;
  }): Promise<AgentCallResult> {
    const reader = body.getReader();
    const cancel = () => void reader.cancel(signal.reason).catch(() => {});
    signal.addEventListener("abort", cancel, { once: true });
    try {
      for await (const raw of sseEvents(reader)) {
        if (signal.aborted) return { kind: "aborted" };
        if (!KNOWN_EVENTS.has(raw.event)) continue;
        const event = parseEvent(raw);
        if (event === null) {
          return failed({
            code: "bad_response",
            message: `The server sent a ${raw.event} event Whisper cannot read.`,
          });
        }
        switch (event.event) {
          case "text":
          case "thinking":
          case "thinking_delta":
          case "server_tool":
            onEvent(event);
            break;
          case "tool_call":
            onCredits(credits(event.data));
            return {
              kind: "tool_call",
              assistantContent: event.data.assistantContent,
              calls: event.data.calls,
              containerId: event.data.containerId,
              credits: credits(event.data),
            };
          case "done":
            onCredits(credits(event.data));
            return {
              kind: "done",
              stopReason: event.data.stopReason,
              assistantContent: event.data.assistantContent,
              containerId: event.data.containerId,
              credits: credits(event.data),
            };
          case "error":
            if ("balance" in event.data) onCredits(credits(event.data));
            return failed({
              code: event.data.code,
              message: event.data.message,
            });
          default: {
            const _exhaustive: never = event;
            return _exhaustive;
          }
        }
      }
    } catch (error) {
      if (signal.aborted) return { kind: "aborted" };
      return failed({
        code: "network",
        message: `The answer was cut off: ${errorMessage(error)}`,
      });
    } finally {
      signal.removeEventListener("abort", cancel);
    }
    if (signal.aborted) return { kind: "aborted" };
    return failed({
      code: "bad_response",
      message: "The answer ended before it was complete.",
    });
  }

  async function send({
    request,
    signal,
    onEvent,
  }: {
    request: AgentRequest;
    signal: AbortSignal;
    onEvent: (event: AgentProgress) => void;
  }): Promise<AgentCallResult> {
    const session = sessionOf(currentUser);
    if (session.kind === "signedOut") return failed(SIGNED_OUT);
    let response: Response;
    try {
      response = await fetch(`${apiBaseUrl}/api/agent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          "X-Session-UUID": session.sessionUuid,
        },
        body: JSON.stringify(request),
        signal,
      });
    } catch (error) {
      if (signal.aborted) return { kind: "aborted" };
      return failed({
        code: "network",
        message: `Whisper could not reach the server: ${errorMessage(error)}`,
      });
    }
    if (!response.ok) return failed(await failureOfResponse(response));
    if (!response.body) {
      return failed({
        code: "bad_response",
        message: "The server answered without a body.",
      });
    }
    return readStream({ body: response.body, signal, onEvent });
  }

  return {
    call: async ({
      request,
      signal,
      onEvent = () => {},
    }: {
      request: AgentRequest;
      signal: AbortSignal;
      onEvent?: (event: AgentProgress) => void;
    }): Promise<AgentCallResult> => {
      const result = await send({ request, signal, onEvent });
      if (result.kind === "failed") onFailure(result.failure);
      return result;
    },
  };
}
