import { z } from "zod";
import type { ReadCurrentUser } from "@/main/auth/current-user";
import { logger } from "@/main/logger/logger";
import type { Fetch } from "@/main/whisper-app/whisper-app-fetch";
import { sessionOf } from "./agent-client";

const log = logger.child({ module: "ChatTitles" });

const LONGEST_TEXT = 1000;
const LONGEST_TITLE = 80;
const TIMEOUT_MS = 30_000;

const ReplySchema = z.object({
  success: z.literal(true),
  data: z.object({ title: z.string().trim().min(1).max(LONGEST_TITLE) }),
});

const HALF_AN_EMOJI = /[\uD800-\uDBFF]$/;

const opening = (text: string): string =>
  text.trim().slice(0, LONGEST_TEXT).replace(HALF_AN_EMOJI, "");

export type ChatTitles = ReturnType<typeof createChatTitles>;

export function createChatTitles({
  apiBaseUrl,
  fetch,
  currentUser,
}: {
  apiBaseUrl: string;
  fetch: Fetch;
  currentUser: ReadCurrentUser;
}) {
  return {
    write: async ({
      question,
      answer,
    }: {
      question: string;
      answer: string;
    }): Promise<string | null> => {
      const exchange = { question: opening(question), answer: opening(answer) };
      const session = sessionOf(currentUser);
      if (
        session.kind === "signedOut" ||
        exchange.question === "" ||
        exchange.answer === ""
      )
        return null;
      try {
        const response = await fetch(`${apiBaseUrl}/api/agent/title`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Session-UUID": session.sessionUuid,
          },
          body: JSON.stringify(exchange),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const reply = ReplySchema.safeParse(
          await response.json().catch(() => null),
        );
        if (reply.success) return reply.data.data.title;
        log.warn({ status: response.status }, "The server wrote no chat title");
      } catch (error) {
        log.warn({ err: error }, "The chat title call failed");
      }
      return null;
    },
  };
}
