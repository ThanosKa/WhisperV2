import { z } from "zod";
import type { AgentFailureCode, AiChoice } from "./agent-contract";
import type { ScreenshotData } from "./ipc-types";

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

export type AskAnswer =
  | { kind: "waiting" }
  | {
      kind: "streaming";
      text: string;
      thinking: string;
      thinkingMs: number | null;
      citations: Citation[];
      activity: AskActivity | null;
    }
  | {
      kind: "done";
      text: string;
      thinking: string;
      thinkingMs: number | null;
      citations: Citation[];
    }
  | {
      kind: "interrupted";
      text: string;
      thinking: string;
      thinkingMs: number | null;
      citations: Citation[];
    }
  | {
      kind: "failed";
      text: string;
      thinking: string;
      thinkingMs: number | null;
      citations: Citation[];
      code: AgentFailureCode;
      error: string;
    };

export type AskTurn = {
  id: number;
  question: string;
  answer: AskAnswer;
  summarizedBefore: boolean;
};

export type AskScreenshot = { turnId: number; screenshot: ScreenshotData };

export type ContextSize = { tokens: number; limit: number };

export type AskChat = { ai: AiChoice; context: ContextSize };

export type AskState = {
  thread: AskTurn[];
  showTextInput: boolean;
  chat: AskChat | null;
};
