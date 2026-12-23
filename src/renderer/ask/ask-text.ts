import type { AskStep, Citation } from "@/shared/ask-thread";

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

const quoted = (text: string): string => `“${text.trim()}”`;

function pageName({ url }: { url: string | null }): string {
  if (url === null || !URL.canParse(url)) return "a page";
  const { hostname, pathname } = new URL(url);
  return `${hostname.replace(/^www\./, "")}${pathname.replace(/\/$/, "")}`;
}

export function stepText({ step }: { step: AskStep }): string {
  switch (step.kind) {
    case "web_search": {
      const topic = step.query?.trim() ? ` for ${quoted(step.query)}` : "";
      return step.failed
        ? `Couldn’t search the web${topic}`
        : `Searched the web${topic}`;
    }
    case "web_fetch": {
      const page = pageName({ url: step.url });
      return step.failed ? `Couldn’t open ${page}` : `Read ${page}`;
    }
    case "search_conversations": {
      const topic = step.query?.trim() ? ` for ${quoted(step.query)}` : "";
      return step.failed
        ? `Couldn’t search your conversations${topic}`
        : `Searched your conversations${topic}`;
    }
    case "read_conversation":
      return step.failed ? `Couldn’t open ${step.title}` : `Read ${step.title}`;
  }
}

const andList = new Intl.ListFormat("en", { type: "conjunction" });

const things = ({
  count,
  one,
  many,
}: {
  count: number;
  one: string;
  many: string;
}): string[] =>
  count === 0 ? [] : [count === 1 ? `a ${one}` : `${count} ${many}`];

export function stepsText({ steps }: { steps: AskStep[] }): {
  done: string;
  failed: string;
} {
  const worked = (wanted: AskStep["kind"]): number =>
    steps.filter(({ kind, failed }) => kind === wanted && !failed).length;
  const searched = andList.format([
    ...(worked("search_conversations") > 0 ? ["your conversations"] : []),
    ...(worked("web_search") > 0 ? ["the web"] : []),
  ]);
  const read = andList.format([
    ...things({
      count: worked("read_conversation"),
      one: "conversation",
      many: "conversations",
    }),
    ...things({ count: worked("web_fetch"), one: "page", many: "pages" }),
  ]);
  const done = [
    ...(searched === "" ? [] : [`searched ${searched}`]),
    ...(read === "" ? [] : [`read ${read}`]),
  ].join(", ");
  const failures = steps.filter(({ failed }) => failed).length;
  return {
    done: done.charAt(0).toUpperCase() + done.slice(1),
    failed:
      failures === 0
        ? ""
        : `${failures} ${failures === 1 ? "step" : "steps"} didn’t work`,
  };
}
