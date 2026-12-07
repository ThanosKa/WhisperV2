import { z } from "zod";
import type { ReadCurrentUser } from "@/main/auth/current-user";
import { errorMessage } from "@/main/logger/errors";
import type { Fetch } from "@/main/whisper-app/whisper-app-fetch";
import {
  AiSettingsSchema,
  type AiSettings,
  type AiSettingsChange,
  type AiSettingsResult,
} from "@/shared/agent-contract";
import { SIGNED_OUT, failureOfResponse, sessionOf } from "./agent-client";

const ReplySchema = z.object({
  success: z.literal(true),
  data: AiSettingsSchema,
});

export type AiSettingsStore = ReturnType<typeof createAiSettings>;

export function createAiSettings({
  apiBaseUrl,
  fetch,
  currentUser,
}: {
  apiBaseUrl: string;
  fetch: Fetch;
  currentUser: ReadCurrentUser;
}) {
  let cached: { sessionUuid: string; settings: AiSettings } | null = null;

  async function exchange({
    sessionUuid,
    change,
  }: {
    sessionUuid: string;
    change: AiSettingsChange | null;
  }): Promise<AiSettingsResult> {
    let response: Response;
    try {
      response = await fetch(`${apiBaseUrl}/api/settings/ai`, {
        method: change === null ? "GET" : "PUT",
        headers: {
          "X-Session-UUID": sessionUuid,
          ...(change === null ? {} : { "Content-Type": "application/json" }),
        },
        ...(change === null ? {} : { body: JSON.stringify(change) }),
      });
    } catch (error) {
      return {
        kind: "failed",
        failure: {
          code: "network",
          message: `Whisper could not reach the server: ${errorMessage(error)}`,
        },
      };
    }
    if (response.status === 403) {
      return {
        kind: "failed",
        failure: {
          code: "model_not_allowed",
          message: "This model needs a paid plan.",
        },
      };
    }
    if (!response.ok) {
      return { kind: "failed", failure: await failureOfResponse(response) };
    }
    const reply = ReplySchema.safeParse(
      await response.json().catch(() => null),
    );
    if (!reply.success) {
      return {
        kind: "failed",
        failure: {
          code: "bad_response",
          message: "The server sent AI settings Whisper cannot read.",
        },
      };
    }
    cached = { sessionUuid, settings: reply.data.data };
    return { kind: "loaded", settings: reply.data.data };
  }

  async function load({
    change,
    fresh,
  }: {
    change: AiSettingsChange | null;
    fresh: boolean;
  }): Promise<AiSettingsResult> {
    const session = sessionOf(currentUser);
    if (session.kind === "signedOut") {
      cached = null;
      return { kind: "failed", failure: SIGNED_OUT };
    }
    if (
      change === null &&
      !fresh &&
      cached?.sessionUuid === session.sessionUuid
    )
      return { kind: "loaded", settings: cached.settings };
    return exchange({ sessionUuid: session.sessionUuid, change });
  }

  return {
    get: () => load({ change: null, fresh: false }),
    refresh: () => load({ change: null, fresh: true }),
    set: (change: AiSettingsChange) => load({ change, fresh: true }),
  };
}
