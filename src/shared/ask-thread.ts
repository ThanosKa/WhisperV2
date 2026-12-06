import { z } from "zod";
import type { ScreenshotData } from "./ipc-types";

export const CitationSchema = z.object({
  url: z.string().refine((url) => URL.canParse(url)),
  title: z.string(),
});
export type Citation = z.infer<typeof CitationSchema>;

export type AskAnswer =
  | { kind: "waiting" }
  | {
      kind: "streaming";
      text: string;
      citations: Citation[];
      searching: boolean;
      searchQueries: string[];
    }
  | { kind: "done"; text: string; citations: Citation[] }
  | { kind: "interrupted"; text: string; citations: Citation[] }
  | { kind: "failed"; text: string; citations: Citation[]; error: string };

export type AskTurn = {
  id: number;
  question: string;
  answer: AskAnswer;
};

export type AskScreenshot = { turnId: number; screenshot: ScreenshotData };

export type AskState = {
  thread: AskTurn[];
  showTextInput: boolean;
  useScreenCapture: boolean;
};
