import { type AiMessage } from "@/lib/api/types";

export type QaPair = { question: AiMessage; answer: AiMessage | null };

export const pairQuestions = (messages: readonly AiMessage[]): QaPair[] =>
  messages.flatMap((message, index) => {
    if (message.role !== "user") return [];
    const next = messages[index + 1];
    return [
      { question: message, answer: next?.role === "assistant" ? next : null },
    ];
  });
