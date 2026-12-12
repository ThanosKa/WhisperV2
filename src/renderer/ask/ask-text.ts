import type { Citation } from "@/shared/ask-thread";

export type CopyBlock =
  | { kind: "question"; text: string }
  | { kind: "answer"; text: string; sources: Citation[] | null }
  | { kind: "waiting" };

const sourcesText = ({ sources }: { sources: readonly Citation[] }): string =>
  sources.length === 0
    ? ""
    : `\n\nSources:${sources.map(({ title, url }) => (title.trim() ? `\n- ${title.trim()}: ${url}` : `\n- ${url}`)).join("")}`;

export function conversationText({ blocks }: { blocks: CopyBlock[] }): string {
  const lines = blocks.flatMap((block) => {
    switch (block.kind) {
      case "question": {
        const text = block.text.trim();
        return text ? [`Question: ${text}`] : [];
      }
      case "answer": {
        const text = block.text.trim();
        return text
          ? [
              `Answer: ${text}${sourcesText({ sources: block.sources ?? [] })}`,
              "",
            ]
          : [];
      }
      case "waiting":
        return ["Answer: ", ""];
    }
  });
  return lines.join("\n").trim();
}

export function messageCopyText({
  text,
  sources,
}: {
  text: string;
  sources: Citation[] | null;
}): string | null {
  const trimmed = text.trim();
  return trimmed
    ? `${trimmed}${sourcesText({ sources: sources ?? [] })}`
    : null;
}

const QUESTION_LABEL_LENGTH = 30;

export function truncatedQuestion({ question }: { question: string }): string {
  return question.length <= QUESTION_LABEL_LENGTH
    ? question
    : `${question.substring(0, QUESTION_LABEL_LENGTH)}...`;
}

export function screenshotLabel({ timestamp }: { timestamp: number }): string {
  const taken = new Date(timestamp);
  const date = taken.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const time = taken.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `Screenshot • ${date} ${time}`;
}

const MIN_WINDOW_HEIGHT = 50;
const MAX_WINDOW_HEIGHT = 650;
const BORDER_PADDING = 10;
const GROW_TOLERANCE = 4;

export function askWindowHeight({
  contentHeight,
}: {
  contentHeight: number;
}): number {
  return Math.min(
    MAX_WINDOW_HEIGHT,
    Math.max(MIN_WINDOW_HEIGHT, contentHeight + BORDER_PADDING),
  );
}

export function growsWindow({
  contentHeight,
  windowHeight,
}: {
  contentHeight: number;
  windowHeight: number;
}): boolean {
  return askWindowHeight({ contentHeight }) > windowHeight - GROW_TOLERANCE;
}

export type SourceCard = {
  id: string;
  title: string;
  url: string;
  domain: string | undefined;
};

export function sourceCards({
  sources,
}: {
  sources: Citation[];
}): SourceCard[] {
  return sources.map(({ url, title }) => ({
    id: url,
    title: title.trim() || url,
    url,
    domain: URL.canParse(url) ? new URL(url).hostname : undefined,
  }));
}
