import {
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { ResetAfter } from "@/renderer/shared/reset-after";
import {
  rehypeCitationLinks,
  rehypeHtmlAsText,
  type CitationLink,
} from "./markdown-plugins";

const COPIED_FOR_MS = 1200;

function useCopiedLabel() {
  const [copied, setCopied] = useState(false);
  return {
    copied,
    markCopied: () => setCopied(true),
    resetTimer: copied ? (
      <ResetAfter ms={COPIED_FOR_MS} onElapsed={() => setCopied(false)} />
    ) : null,
  };
}

const writeClipboard = ({ text }: { text: string }) =>
  void navigator.clipboard.writeText(text).catch(() => undefined);

function CodeBlock({ children }: { children?: ReactNode }) {
  const pre = useRef<HTMLPreElement>(null);
  const { copied, markCopied, resetTimer } = useCopiedLabel();
  const copy = () => {
    writeClipboard({
      text: pre.current?.querySelector("code")?.textContent ?? "",
    });
    markCopied();
  };
  return (
    <div className="code-chrome">
      {resetTimer}
      <div className="code-bar">
        <span className="code-lang" />
        <button type="button" className="code-copy" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre ref={pre}>{children}</pre>
    </div>
  );
}

const tableText = ({ table }: { table: HTMLTableElement }): string =>
  Array.from(table.querySelectorAll("tr"))
    .map((row) =>
      Array.from(row.querySelectorAll("th, td"))
        .map((cell) => cell.textContent.trim())
        .join("\t"),
    )
    .join("\n");

function Table({ children }: { children?: ReactNode }) {
  const table = useRef<HTMLTableElement>(null);
  const { copied, markCopied, resetTimer } = useCopiedLabel();
  const copy = () => {
    if (table.current === null) return;
    writeClipboard({ text: tableText({ table: table.current }) });
    markCopied();
  };
  return (
    <div className="table-wrapper">
      {resetTimer}
      <button type="button" className="table-copy" onClick={copy}>
        {copied ? "Copied" : "Copy Table"}
      </button>
      <table ref={table}>{children}</table>
    </div>
  );
}

const isWebLink = (href: string) => /^https?:\/\//i.test(href);

function Link({ href = "", title, className, children }: ComponentProps<"a">) {
  const isCitation = className === "citation-link";
  const open = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isWebLink(href)) return;
    event.preventDefault();
    event.stopPropagation();
    window.api.common.openExternal(href).catch(() => undefined);
  };
  return (
    <a
      href={href}
      title={title}
      target="_blank"
      rel={isCitation ? undefined : "noopener noreferrer"}
      className={isCitation ? className : "ai-link"}
      onClick={open}
    >
      {children}
    </a>
  );
}

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => <Table>{children}</Table>,
  a: Link,
  del: ({ children }) => <s>{children}</s>,
  th: ({ children }) => <th>{children}</th>,
  td: ({ children }) => <td>{children}</td>,
};

const remarkPlugins = [remarkGfm, remarkBreaks];

const NO_CITATIONS: readonly CitationLink[] = [];

/** Renders `text` as markdown. React Compiler skips the render when the text and the citations did not change. */
export function Markdown({
  text,
  citations = NO_CITATIONS,
}: {
  text: string;
  citations?: readonly CitationLink[];
}) {
  return (
    <ReactMarkdown
      remarkPlugins={remarkPlugins}
      rehypePlugins={[rehypeHtmlAsText, [rehypeCitationLinks, { citations }]]}
      components={components}
    >
      {text}
    </ReactMarkdown>
  );
}
