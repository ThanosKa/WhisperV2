import { z } from "zod";
import { AGENT_FAILURE_CODES, type AiChoice } from "./agent-contract";
import type { ScreenshotData } from "./ipc-types";

export const AskChatIdSchema = z.string().brand<"AskChatId">();
export type AskChatId = z.infer<typeof AskChatIdSchema>;

export const MAX_CHAT_TITLE = 100;

export const CitationSchema = z.object({
  url: z.string().refine((url) => URL.canParse(url)),
  title: z.string(),
});
export type Citation = z.infer<typeof CitationSchema>;

export type AskActivity =
  | { kind: "thinking" }
  | { kind: "summarizing" }
  | { kind: "web_search" }
  | { kind: "web_fetch" }
  | { kind: "searching_conversations" }
  | { kind: "reading_conversation"; title: string };

const AnswerContentSchema = z.object({
  text: z.string(),
  thinking: z.string(),
  thinkingMs: z.number().nullable(),
  citations: z.array(CitationSchema),
});
export type AnswerContent = z.infer<typeof AnswerContentSchema>;

export const NO_CONTENT: AnswerContent = {
  text: "",
  thinking: "",
  thinkingMs: null,
  citations: [],
};

export const FinishedAnswerSchema = z.discriminatedUnion("kind", [
  AnswerContentSchema.extend({ kind: z.literal("done") }),
  AnswerContentSchema.extend({ kind: z.literal("interrupted") }),
  AnswerContentSchema.extend({
    kind: z.literal("failed"),
    code: z.enum(AGENT_FAILURE_CODES),
    error: z.string(),
  }),
]);
export type FinishedAnswer = z.infer<typeof FinishedAnswerSchema>;

export type AskAnswer =
  | { kind: "waiting" }
  | (AnswerContent & { kind: "streaming"; activity: AskActivity | null })
  | FinishedAnswer;

export type AskTurn = {
  id: number;
  question: string;
  answer: AskAnswer;
  summarizedBefore: boolean;
};

export type AskScreenshot = { turnId: number; screenshot: ScreenshotData };

export type ContextSize = { tokens: number; limit: number };

export type AskChat = {
  id: AskChatId;
  ai: AiChoice;
  context: ContextSize;
};

export type AskChatSummary = {
  id: AskChatId;
  title: string;
  lastActivityAt: number;
};

export type AskState = {
  thread: AskTurn[];
  chat: AskChat | null;
};
