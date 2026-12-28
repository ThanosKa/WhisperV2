"use client";

import { createContext, use, type ComponentProps } from "react";
import { Check } from "lucide-react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import {
  coldarkCold,
  coldarkDark,
} from "react-syntax-highlighter/dist/cjs/styles/prism";
import {
  Markdown as SharedMarkdown,
  plainTag,
  type ExtraProps,
  type MarkdownComponents,
} from "@whisper/ui/components/markdown";
import { cn } from "@whisper/ui/lib/cn";
import { useIsDark } from "@/lib/theme";

const NUMBERED_FROM_LINES = 6;

const codeOf = ({ node }: ExtraProps) => {
  const code = node?.children.find(
    (child) => child.type === "element" && child.tagName === "code",
  );
  if (code?.type !== "element") return { text: "", language: undefined };
  const classes = code.properties.className;
  const named = Array.isArray(classes)
    ? classes.map(String).find((name) => name.startsWith("language-"))
    : undefined;
  return {
    text: code.children
      .map((child) => (child.type === "text" ? child.value : ""))
      .join("")
      .replace(/\n$/, ""),
    language: named?.slice("language-".length),
  };
};

function CodeBlock({ node }: ExtraProps) {
  const dark = useIsDark();
  const { text, language } = codeOf({ node });
  if (text.trim() === "") return null;
  if (language === undefined)
    return (
      <pre
        dir="ltr"
        className="my-3 overflow-x-auto contain-inline-size rounded-lg bg-code p-4 text-small text-code-foreground"
      >
        <code className="font-mono">{text}</code>
      </pre>
    );
  return (
    <div dir="ltr" className="my-3 contain-inline-size">
      <SyntaxHighlighter
        style={dark ? coldarkDark : coldarkCold}
        language={language}
        PreTag="div"
        codeTagProps={{ className: "font-mono bg-transparent!" }}
        className="rounded-lg bg-code! text-code-foreground!"
        showLineNumbers={text.split("\n").length >= NUMBERED_FROM_LINES}
      >
        {text}
      </SyntaxHighlighter>
    </div>
  );
}

const InsideLink = createContext(false);

const isOutsideLink = (href: string) => /^(https?:\/\/|mailto:)/i.test(href);

function Link({
  href = "",
  children,
  node: _node,
  ...props
}: ComponentProps<"a"> & ExtraProps) {
  const outside = isOutsideLink(href);
  if (!outside && !href.startsWith("#")) return children;
  return (
    <InsideLink value>
      <a
        {...props}
        href={href}
        {...(outside && { target: "_blank", rel: "noopener noreferrer" })}
        className="text-accent-text underline underline-offset-2 transition-colors hover:text-accent-text/80"
      >
        {children}
      </a>
    </InsideLink>
  );
}

function ImageLink({ src, alt }: ComponentProps<"img"> & ExtraProps) {
  const insideLink = use(InsideLink);
  const href = typeof src === "string" ? src : "";
  const text = alt || href;
  return insideLink ? text : <Link href={href}>{text}</Link>;
}

function TaskMark({ checked = false }: ComponentProps<"input"> & ExtraProps) {
  return (
    <span className="absolute -start-5 top-1 flex size-3.5 items-center justify-center text-muted-foreground">
      {checked ? (
        <Check aria-hidden strokeWidth={2.5} className="size-3.5" />
      ) : (
        <span aria-hidden className="size-1.25 rounded-full bg-current" />
      )}
      <span className="sr-only">{checked ? "Done: " : "Not done: "}</span>
    </span>
  );
}

const LARGE_HEADING = "text-title font-semibold text-foreground";
const SMALL_HEADING = "text-body font-semibold text-foreground";
const LIST =
  "mb-3 ms-5 space-y-1.5 text-foreground marker:text-muted-foreground [li>&]:mt-1.5 [li>&]:mb-0";

const components: MarkdownComponents = {
  h1: ({ children, dir }) => (
    <h1 dir={dir} className={cn("mt-6 mb-3", LARGE_HEADING)}>
      {children}
    </h1>
  ),
  h2: ({ children, id, dir }) => (
    <h2 dir={dir} id={id} className={cn("mt-5 mb-2", LARGE_HEADING)}>
      {children}
    </h2>
  ),
  h3: ({ children, dir }) => (
    <h3 dir={dir} className={cn("mt-4 mb-2", SMALL_HEADING)}>
      {children}
    </h3>
  ),
  h4: ({ children, dir }) => (
    <h4 dir={dir} className={cn("mt-3 mb-2", SMALL_HEADING)}>
      {children}
    </h4>
  ),
  h5: ({ children, dir }) => (
    <h5
      dir={dir}
      className="mt-3 mb-2 text-small font-semibold text-foreground"
    >
      {children}
    </h5>
  ),
  h6: ({ children, dir }) => (
    <h6
      dir={dir}
      className="mt-3 mb-2 text-small font-semibold text-muted-foreground"
    >
      {children}
    </h6>
  ),
  p: ({ children, dir }) => (
    <p dir={dir} className="mb-3 text-pretty text-foreground last:mb-0">
      {children}
    </p>
  ),
  a: Link,
  img: ImageLink,
  ul: ({ children, dir }) => (
    <ul dir={dir} className={cn("list-disc", LIST)}>
      {children}
    </ul>
  ),
  ol: ({ children, start, dir }) => (
    <ol dir={dir} start={start} className={cn("list-decimal", LIST)}>
      {children}
    </ol>
  ),
  li: ({ children, id, className }) => (
    <li
      id={id}
      className={cn(
        "text-pretty",
        className?.includes("task-list-item") && "relative list-none",
      )}
    >
      {children}
    </li>
  ),
  input: TaskMark,
  pre: CodeBlock,
  inlineCode: ({ children }) => (
    <code className="rounded-sm bg-foreground/8 px-1.5 py-0.5 font-mono text-small text-foreground">
      {children}
    </code>
  ),
  blockquote: ({ children, dir }) => (
    <blockquote
      dir={dir}
      className="my-3 border-s-2 border-border ps-4 text-muted-foreground"
    >
      {children}
    </blockquote>
  ),
  table: ({ children, dir }) => (
    <div
      dir={dir}
      className="mb-4 overflow-x-auto rounded-lg contain-inline-size border border-border"
    >
      <table className="min-w-full border-collapse text-small wrap-break-word">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-border bg-muted">{children}</thead>
  ),
  tbody: ({ children }) => (
    <tbody className="divide-y divide-border">{children}</tbody>
  ),
  th: ({ children, style }) => (
    <th
      style={style}
      className="max-w-sm border-e border-border px-3 py-2 text-start font-medium text-foreground last:border-e-0"
    >
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td
      style={style}
      className="max-w-sm border-e border-border px-3 py-2 text-foreground last:border-e-0"
    >
      {children}
    </td>
  ),
  hr: () => <hr className="my-6 border-border" />,
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  del: plainTag("del"),
  sup: plainTag("sup"),
  section: plainTag("section"),
  tr: plainTag("tr"),
};

type MarkdownProps = {
  content: string;
  className?: string;
};

export function Markdown({ content, className }: MarkdownProps) {
  return (
    <SharedMarkdown
      components={components}
      className={cn("wrap-anywhere", className)}
    >
      {content}
    </SharedMarkdown>
  );
}
