import { type AiMessage } from "@/lib/api/types";

export type QaPair = { question: AiMessage; answer: AiMessage | null };

export const pairQuestions = (messages: readonly AiMessage[]): QaPair[] =>
  messages.flatMap((message, index) => {
    if (message.role !== "user") return [];
    const next = messages[index + 1];
    const answered = next?.role === "assistant" && next.content?.trim();
    return [{ question: message, answer: answered ? next : null }];
  });
