import { randomUUID } from "crypto";
import type { AgentFailure } from "@/shared/agent-contract";
import { PROMPT_VERSION_OF } from "@/shared/agent-contract";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import { SIGNED_OUT, type AgentClient } from "./agent-client";
import type { AiSettingsStore } from "./ai-settings";

export type ListenAsk =
  | {
      kind: "listen_analysis";
      presetId: string;
      role: string;
      previousItems: string[];
      transcript: string;
      question: string | null;
    }
  | {
      kind: "summary";
      presetId: string;
      personalization: string;
      transcript: string;
    };

export type ListenAnswer =
  | { kind: "answered"; text: string }
  | { kind: "failed"; failure: AgentFailure };

const transcription = (transcript: string): string =>
  `<transcription>\n${transcript}\n</transcription>`;

function userContent(ask: ListenAsk): string {
  switch (ask.kind) {
    case "listen_analysis": {
      const previous =
        ask.previousItems.length > 0 ? ask.previousItems.join("\n") : "(none)";
      const question =
        ask.question === null
          ? ""
          : `\n\n<question>\n${ask.question}\n</question>`;
      return `<previous>\n${previous}\n</previous>\n\n${transcription(ask.transcript)}${question}`;
    }
    case "summary":
      return transcription(ask.transcript);
    default: {
      const _exhaustive: never = ask;
      return _exhaustive;
    }
  }
}

export const LISTEN_AGENT_TIMEOUT_MS = 180_000;

export type ListenAgent = ReturnType<typeof createListenAgent>;

export function createListenAgent({
  client,
  settings,
  currentUser,
  timeoutMs = LISTEN_AGENT_TIMEOUT_MS,
}: {
  client: Pick<AgentClient, "call">;
  settings: Pick<AiSettingsStore, "get">;
  currentUser: ReadCurrentUser;
  timeoutMs?: number;
}) {
  return {
    answer: async (ask: ListenAsk): Promise<ListenAnswer> => {
      const asker = userIdOf(currentUser());
      const loaded = await settings.get();
      if (userIdOf(currentUser()) !== asker)
        return { kind: "failed", failure: SIGNED_OUT };
      if (loaded.kind === "failed") return loaded;
      const { model, effort } = loaded.settings.listen;
      const result = await client.call({
        request: {
          conversationId: randomUUID(),
          kind: ask.kind,
          presetId: ask.presetId,
          role:
            ask.kind === "listen_analysis" && ask.role !== "" ? ask.role : null,
          model,
          effort,
          promptVersion: PROMPT_VERSION_OF[ask.kind],
          messages: [{ role: "user", content: userContent(ask) }],
          ...(ask.kind === "summary" && ask.personalization !== ""
            ? { personalization: ask.personalization }
            : {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      switch (result.kind) {
        case "done":
          if (result.stopReason === "max_tokens")
            return {
              kind: "failed",
              failure: {
                code: "cut_off",
                message: "The answer reached its length limit.",
              },
            };
          return {
            kind: "answered",
            text: result.assistantContent
              .flatMap((block) =>
                block.type === "text" && typeof block.text === "string"
                  ? [block.text]
                  : [],
              )
              .join(""),
          };
        case "failed":
          return result;
        case "tool_call":
          return {
            kind: "failed",
            failure: {
              code: "bad_response",
              message:
                "The server asked Listen to run a tool it does not have.",
            },
          };
        case "aborted":
          return {
            kind: "failed",
            failure: {
              code: "network",
              message: "The server did not answer in time.",
            },
          };
        default: {
          const _exhaustive: never = result;
          return _exhaustive;
        }
      }
    },
  };
}
