import { z } from "zod";
import { AGENT_FAILURE_CODES, type AiChoice } from "./agent-contract";
import type { ScreenshotData } from "./ipc-types";

export const AskChatIdSchema = z.string().brand<"AskChatId">();
export type AskChatId = z.infer<typeof AskChatIdSchema>;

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

const stepShape = { at: z.number(), failed: z.boolean() };

export const AskStepSchema = z.discriminatedUnion("kind", [
  z.object({
    ...stepShape,
    kind: z.literal("web_search"),
    query: z.string().nullable(),
  }),
  z.object({
    ...stepShape,
    kind: z.literal("web_fetch"),
    url: z.string().nullable(),
  }),
  z.object({
    ...stepShape,
    kind: z.literal("search_conversations"),
    query: z.string().nullable(),
  }),
  z.object({
    ...stepShape,
    kind: z.literal("read_conversation"),
    title: z.string(),
  }),
]);
export type AskStep = z.infer<typeof AskStepSchema>;

const AnswerContentSchema = z.object({
  text: z.string(),
  thinking: z.string(),
  thinkingMs: z.number().nullable(),
  steps: z.array(AskStepSchema).default([]),
  citations: z.array(CitationSchema),
});
export type AnswerContent = z.infer<typeof AnswerContentSchema>;

export const NO_CONTENT: AnswerContent = {
  text: "",
  thinking: "",
  thinkingMs: null,
  steps: [],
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
