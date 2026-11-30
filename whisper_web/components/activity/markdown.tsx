"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/cjs/styles/prism";

function textOf({ children }: { children: React.ReactNode }): string {
  if (typeof children === "string") return children;
  if (typeof children === "number") return textOf({ children });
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
  return (
    <div className={`prose prose-gray max-w-none ${className || ""}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-2xl font-bold text-ink mt-6 mb-4 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-xl font-semibold text-ink mt-5 mb-3">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-lg font-semibold text-ink mt-4 mb-2">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-base font-semibold text-ink mt-3 mb-2">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="text-ink-body leading-7 mb-4 last:mb-0">{children}</p>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-info hover:text-info-strong underline transition-colors"
            >
              {children}
            </a>
          ),
          ul: ({ children }) => (
            <ul className="list-disc list-inside space-y-2 text-ink-body mb-4 ml-4">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-inside space-y-2 text-ink-body mb-4 ml-4">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-7">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-info-accent bg-info-wash pl-4 pr-4 py-2 italic text-ink-secondary my-4 rounded-r-md">
              {children}
            </blockquote>
          ),
          code: ({ className, children, ...props }) => {
            const match = /language-(\w+)/.exec(className || "");
            const isInline = !textOf({ children }).includes("\n");

            if (isInline) {
              return (
                <code
                  className="bg-well text-ink rounded-sm px-1.5 py-0.5 font-mono text-sm font-medium"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            if (match) {
              return (
                <div className="my-4">
                  <SyntaxHighlighter
                    style={oneDark}
                    language={match[1]}
                    PreTag="div"
                    className="rounded-md bg-code! text-code-foreground!"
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
              <pre className="bg-code text-code-foreground rounded-md p-4 overflow-x-auto text-sm my-4">
                <code className="font-mono" {...props}>
                  {children}
                </code>
              </pre>
            );
          },
          table: ({ children }) => (
            <div className="overflow-x-auto mb-6 rounded-lg border border-line">
              <table className="min-w-full text-sm border-collapse">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-canvas border-b border-line">{children}</thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-line">{children}</tbody>
          ),
          th: ({ children }) => (
            <th className="px-4 py-3 font-semibold text-ink text-left border-r border-line last:border-r-0">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-3 border-r border-line last:border-r-0 text-ink-body">
              {children}
            </td>
          ),
          hr: () => <hr className="my-8 border-line-strong" />,
          strong: ({ children }) => (
            <strong className="font-semibold text-ink">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-ink-secondary">{children}</em>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
