"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { cn } from "@whisper/ui/lib/cn";
import {
  oneDark,
  oneLight,
} from "react-syntax-highlighter/dist/cjs/styles/prism";

const DARK = "(prefers-color-scheme: dark)";

function subscribeToScheme(onChange: () => void) {
  const query = window.matchMedia(DARK);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useSystemDark() {
  return React.useSyncExternalStore(
    subscribeToScheme,
    () => window.matchMedia(DARK).matches,
    () => false,
  );
}

function textOf({ children }: { children: React.ReactNode }): string {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children))
    return children
      .map((child: React.ReactNode) => textOf({ children: child }))
      .join("");
  return "";
}

type MarkdownProps = {
  content: string;
  className?: string;
};

export function Markdown({ content, className }: MarkdownProps) {
  const dark = useSystemDark();
  return (
    <div className={cn("wrap-anywhere", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-6 mb-3 text-title font-semibold text-foreground first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-5 mb-2 text-title font-semibold text-foreground">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-4 mb-2 text-body font-semibold text-foreground">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-3 mb-2 text-body font-semibold text-foreground">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="mb-3 text-pretty text-foreground last:mb-0">
              {children}
            </p>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-text underline underline-offset-2 transition-colors hover:text-accent-text/80"
            >
              {children}
            </a>
          ),
          ul: ({ children }) => (
            <ul className="mb-3 ml-5 list-disc space-y-1.5 text-foreground marker:text-muted-foreground">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 ml-5 list-decimal space-y-1.5 text-foreground marker:text-muted-foreground">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="text-pretty">{children}</li>,
          pre: ({ children }) => <>{children}</>,
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-s-2 border-border ps-4 text-muted-foreground">
              {children}
            </blockquote>
          ),
          code: ({ className, children, ...props }) => {
            const match = /language-(\w+)/.exec(className || "");
            const isInline = !textOf({ children }).includes("\n");

            if (isInline) {
              return (
                <code
                  className="rounded-sm bg-foreground/8 px-1.5 py-0.5 font-mono text-small text-foreground"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            if (match) {
              return (
                <div className="my-3 contain-inline-size">
                  <SyntaxHighlighter
                    style={dark ? oneDark : oneLight}
                    language={match[1]}
                    PreTag="div"
                    codeTagProps={{ className: "font-mono bg-transparent!" }}
                    className="rounded-lg bg-code! text-code-foreground!"
                    showLineNumbers={
                      textOf({ children }).split("\n").length > 5
                    }
                  >
                    {textOf({ children }).replace(/\n$/, "")}
                  </SyntaxHighlighter>
                </div>
              );
            }

            return (
              <pre className="my-3 overflow-x-auto contain-inline-size rounded-lg bg-code p-4 text-small text-code-foreground">
                <code className="font-mono" {...props}>
                  {children}
                </code>
              </pre>
            );
          },
          table: ({ children }) => (
            <div className="mb-4 overflow-x-auto rounded-lg contain-inline-size border border-border">
              <table className="min-w-full border-collapse text-small">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-border bg-muted">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-border">{children}</tbody>
          ),
          th: ({ children }) => (
            <th className="border-e border-border px-3 py-2 text-start font-medium text-foreground last:border-e-0">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-e border-border px-3 py-2 text-foreground last:border-e-0">
              {children}
            </td>
          ),
          hr: () => <hr className="my-6 border-border" />,
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">
              {children}
            </strong>
          ),
          em: ({ children }) => <em className="italic">{children}</em>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
