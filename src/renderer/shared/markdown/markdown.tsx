import {
  Fragment,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import type { Element } from "hast";
import { Check } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { CopyAction } from "@whisper/ui/components/assistant-message";
import { RunOnMount } from "@/renderer/shared/run-on-mount";
import {
  codeColorsFor,
  languageName,
  loadCodeColors,
  onCodeColorsReady,
  type CodeToken,
} from "./highlight-code";
import {
  rehypeCitationLinks,
  rehypeHtmlAsText,
  rehypeNewWords,
  type CitationLink,
} from "./markdown-plugins";
import { markdownBlocks } from "./markdown-blocks";
import { settledMarkdown } from "./settled-markdown";

const codeOf = (pre: Element | undefined) => {
  const code = pre?.children.find(
    (child): child is Element =>
      child.type === "element" && child.tagName === "code",
  );
  const classes = code?.properties.className;
  const named = Array.isArray(classes)
    ? classes.map(String).find((name) => name.startsWith("language-"))
    : undefined;
  return {
    code: (code?.children ?? [])
      .map((child) => (child.type === "text" ? child.value : ""))
      .join("")
      .replace(/\n$/, ""),
    language: named?.slice("language-".length),
  };
};

const notReady = () => null;

function ColoredLine({ tokens }: { tokens: readonly CodeToken[] }) {
  let start = 0;
  return tokens.map(({ text, color }) => {
    const key = start;
    start += text.length;
    if (color === undefined) return <Fragment key={key}>{text}</Fragment>;
    const style: Record<`--${string}`, string> = { "--code-color": color };
    return (
      <span key={key} className="text-(--code-color)" style={style}>
        {text}
      </span>
    );
  });
}

function CodeBlock({
  code,
  language,
}: {
  code: string;
  language: string | undefined;
}) {
  const colorCode = useSyncExternalStore(
    onCodeColorsReady,
    () => codeColorsFor(language),
    notReady,
  );
  const colored = colorCode?.(code);
  const name = language === undefined ? "Code" : languageName(language);
  return (
    <div className="code-chrome">
      {language !== undefined && (
        <RunOnMount
          key={language}
          run={() => {
            void loadCodeColors(language);
          }}
        />
      )}
      <div className="code-bar" data-not-copied="">
        <span className="code-language">{name}</span>
        <CopyAction copyText={() => code} label="Copy code" />
      </div>
      <pre dir="ltr">
        <code>
          {colored
            ? colored.map((tokens, line) => (
                <Fragment key={line}>
                  {line > 0 && "\n"}
                  <ColoredLine tokens={tokens} />
                </Fragment>
              ))
            : code}
        </code>
      </pre>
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
  return (
    <div className="table-wrapper">
      <div className="table-copy" data-not-copied="">
        <CopyAction
          copyText={() => table.current && tableText({ table: table.current })}
          label="Copy table"
        />
      </div>
      <div className="table-scroll">
        <table ref={table}>{children}</table>
      </div>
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
    window.api.app.openExternal(href).catch(() => undefined);
  };
  return (
    <a
      href={href}
      title={title}
      target="_blank"
      rel={isCitation ? undefined : "noopener noreferrer"}
      className={isCitation ? className : undefined}
      onClick={open}
    >
      {children}
    </a>
  );
}

function TaskBox({ done }: { done: boolean }) {
  return (
    <span className="task-box" data-done={done || undefined} data-not-copied="">
      {done && <Check aria-hidden strokeWidth={2.5} />}
      <span className="sr-only">{done ? "Done:" : "Not done:"}</span>
    </span>
  );
}

const components: Components = {
  pre: ({ node }) => <CodeBlock {...codeOf(node)} />,
  input: ({ checked }) => <TaskBox done={checked === true} />,
  table: ({ children }) => <Table>{children}</Table>,
  a: Link,
  img: ({ src, alt }) => {
    const href = typeof src === "string" ? src : "";
    return <Link href={href}>{alt || href}</Link>;
  },
  del: ({ children }) => <s>{children}</s>,
};

const remarkPlugins = [remarkGfm, remarkBreaks];

const NO_CITATIONS: readonly CitationLink[] = [];

function MarkdownBlock({
  text,
  citations,
  fades,
}: {
  text: string;
  citations: readonly CitationLink[];
  fades: boolean;
}) {
  return (
    <ReactMarkdown
      remarkPlugins={remarkPlugins}
      rehypePlugins={[
        rehypeHtmlAsText,
        [rehypeCitationLinks, { citations }],
        ...(fades ? [rehypeNewWords] : []),
      ]}
      components={components}
    >
      {text}
    </ReactMarkdown>
  );
}

export function Markdown({
  text,
  citations = NO_CITATIONS,
  streaming = false,
}: {
  text: string;
  citations?: readonly CitationLink[];
  streaming?: boolean;
}) {
  const [fades] = useState(streaming);
  const blocks = markdownBlocks(streaming ? settledMarkdown(text) : text);
  return blocks.map((block, index) => (
    <Fragment key={index}>
      {index > 0 && "\n"}
      <MarkdownBlock text={block} citations={citations} fades={fades} />
    </Fragment>
  ));
}
