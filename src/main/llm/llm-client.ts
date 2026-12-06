import { z } from "zod";
import type { ReadCurrentUser } from "@/main/auth/current-user";
import type { Fetch } from "@/main/whisper-app/whisper-app-fetch";

export type LlmPayload = {
  profile: string;
  userContent?: unknown;
  [field: string]: unknown;
};

const ChatAnswerSchema = z.object({
  success: z.literal(true),
  content: z.string(),
});

const ErrorBodySchema = z.object({
  success: z.literal(false),
  error: z.string(),
});

async function errorText(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = ErrorBodySchema.safeParse(body);
  return parsed.success
    ? `${response.status} ${parsed.data.error}`
    : `${response.status} ${response.statusText}`;
}

function validatePayload(payload: LlmPayload): void {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid payload: must be an object");
  }
  if (!payload.profile) {
    throw new Error('Invalid payload: missing required field "profile"');
  }
  const requiresUserContent =
    !payload.profile.endsWith("_analysis") &&
    payload.profile !== "comprehensive_summary";
  if (
    requiresUserContent &&
    (payload.userContent === undefined || payload.userContent === null)
  ) {
    throw new Error('Invalid payload: missing required field "userContent"');
  }
}

export type LlmClientDependencies = {
  apiBaseUrl: string;
  fetch: Fetch;
  currentUser: ReadCurrentUser;
};

export type LlmClient = ReturnType<typeof createLlmClient>;

export function createLlmClient({
  apiBaseUrl,
  fetch,
  currentUser,
}: LlmClientDependencies) {
  function requireSession(): string {
    const user = currentUser();
    if (user.kind !== "signedIn") {
      throw new Error("Not authenticated: missing session. Please sign in.");
    }
    return user.sessionUuid;
  }

  async function chat(payload: LlmPayload): Promise<{ content: string }> {
    const sessionUuid = requireSession();
    validatePayload(payload);

    const res = await fetch(`${apiBaseUrl}/api/llm/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Session-UUID": sessionUuid,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`LLM chat API error: ${await errorText(res)}`);
    }
    const answer = ChatAnswerSchema.safeParse(
      await res.json().catch(() => null),
    );
    if (!answer.success) {
      throw new Error("LLM chat API error: the answer has no text content");
    }
    return { content: answer.data.content };
  }

  async function stream({
    payload,
    signal,
  }: {
    payload: LlmPayload;
    signal?: AbortSignal | undefined;
  }): Promise<Response> {
    const sessionUuid = requireSession();
    validatePayload(payload);

    const response = await fetch(`${apiBaseUrl}/api/llm/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Session-UUID": sessionUuid,
      },
      body: JSON.stringify(payload),
      signal: signal ?? null,
    });

    if (!response.ok) {
      throw new Error(`LLM stream API error: ${await errorText(response)}`);
    }

    return response;
  }

  return { chat, stream };
}
