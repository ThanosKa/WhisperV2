// A small markdown renderer for the fake answers (headings, lists, quotes, bold, italic, code).
// Production keeps shared/markdown (react-markdown); this only has to draw the same shapes.
import type { ReactNode } from "react";

function inline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return (
        <code key={i} className="rounded-sm bg-muted px-1 font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
      return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

type Block =
  | { kind: "h"; text: string }
  | { kind: "p"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "ul" | "ol"; items: string[] };

function blocks(source: string): Block[] {
  const out: Block[] = [];
  for (const raw of source.split("\n")) {
    const line = raw.trimEnd();
    const last = out.at(-1);
    if (!line.trim()) continue;
    if (line.startsWith("#")) out.push({ kind: "h", text: line.replace(/^#+\s*/, "") });
    else if (line.startsWith("> ")) out.push({ kind: "quote", text: line.slice(2) });
    else if (/^\d+\.\s/.test(line)) {
      const item = line.replace(/^\d+\.\s/, "");
      if (last?.kind === "ol") last.items.push(item);
      else out.push({ kind: "ol", items: [item] });
    } else if (/^[-*]\s/.test(line)) {
      const item = line.slice(2);
      if (last?.kind === "ul") last.items.push(item);
      else out.push({ kind: "ul", items: [item] });
    } else out.push({ kind: "p", text: line });
  }
  return out;
}

export function Markdown({ source }: { source: string }) {
  return (
    <div data-slot="markdown" className="flex flex-col gap-2.5 text-body text-foreground/90">
      {blocks(source).map((block, i) => {
        switch (block.kind) {
          case "h":
            return (
              <h3 key={i} className="text-title text-foreground">
                {inline(block.text)}
              </h3>
            );
          case "quote":
            return (
              <blockquote
                key={i}
                data-slot="markdown-quote"
                className="border-s-2 border-primary ps-3 text-foreground italic"
              >
                {inline(block.text)}
              </blockquote>
            );
          case "ul":
          case "ol": {
            const List = block.kind === "ul" ? "ul" : "ol";
            return (
              <List
                key={i}
                className={
                  block.kind === "ul"
                    ? "flex list-disc flex-col gap-1 ps-5 marker:text-muted-foreground"
                    : "flex list-decimal flex-col gap-1 ps-5 marker:text-muted-foreground"
                }
              >
                {block.items.map((item, j) => (
                  <li key={j} className="ps-0.5">
                    {inline(item)}
                  </li>
                ))}
              </List>
            );
          }
          case "p":
            return <p key={i}>{inline(block.text)}</p>;
        }
      })}
    </div>
  );
}
