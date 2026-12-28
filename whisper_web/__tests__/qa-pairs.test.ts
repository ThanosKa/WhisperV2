import { describe, expect, it } from "vitest";
import { pairQuestions } from "@/components/activity/qa-pairs";
import type { AiMessage } from "@/lib/api/types";
import { SessionIdSchema } from "@desktop/shared/session-id";

const message = (id: string): AiMessage => ({
  id,
  session_id: SessionIdSchema.parse("session-1"),
  sent_at: 0,
  role: id.startsWith("Q") ? "user" : "assistant",
  content: id.endsWith("_") ? " \n" : id,
  tokens: null,
  model: null,
  created_at: 0,
});

describe("pairQuestions", () => {
  it.each([
    { messages: "Q1 A1", pairs: "Q1:A1" },
    { messages: "Q1 Q2 A2", pairs: "Q1:- Q2:A2" },
    { messages: "A0 Q1 A1", pairs: "Q1:A1" },
    { messages: "Q1 A1 A2", pairs: "Q1:A1" },
    { messages: "Q1 A1 Q2", pairs: "Q1:A1 Q2:-" },
    { messages: "Q1 A1_ Q2 A2", pairs: "Q1:- Q2:A2" },
    { messages: "", pairs: "" },
  ])("pairs $messages as $pairs", ({ messages, pairs }) => {
    const ids = messages.split(" ").filter(Boolean);

    const paired = pairQuestions(ids.map(message))
      .map(({ question, answer }) => `${question.id}:${answer?.id ?? "-"}`)
      .join(" ");

    expect(paired).toBe(pairs);
  });
});
