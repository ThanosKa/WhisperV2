import { createElement, useId } from "react";
import remarkBreaks from "remark-breaks";
import {
  defaultRehypePlugins,
  defaultRemarkPlugins,
  Streamdown,
  type ExtraProps,
  type StreamdownProps,
} from "streamdown/core";
import { cn } from "@whisper/ui/lib/cn";
import { remarkLineBreakTags } from "@whisper/ui/lib/line-break-tags";
import { settledMarkdown } from "@whisper/ui/lib/settled-markdown";

export type { ExtraProps };
export type MarkdownComponents = NonNullable<StreamdownProps["components"]>;
export type MarkdownPlugins = NonNullable<StreamdownProps["rehypePlugins"]>;

export const plainTag = (tag: keyof HTMLElementTagNameMap) =>
  function PlainTag({ node: _node, ...props }: ExtraProps) {
    return createElement(tag, props);
  };

const { harden: _harden, ...safePlugins } = defaultRehypePlugins;
const safeRehypePlugins = Object.values(safePlugins);
const remarkPlugins = [
  ...Object.values(defaultRemarkPlugins),
  remarkBreaks,
  remarkLineBreakTags,
];

const unfinishedMarks: StreamdownProps["remend"] = {
  katex: false,
  inlineKatex: false,
  linkMode: "text-only",
};
const linkSafety: StreamdownProps["linkSafety"] = { enabled: false };
const NO_PLUGINS: MarkdownPlugins = [];

export function Markdown({
  children,
  components,
  streaming = false,
  rehypePlugins = NO_PLUGINS,
  className,
}: {
  children: string;
  components: MarkdownComponents;
  streaming?: boolean;
  rehypePlugins?: MarkdownPlugins;
  className?: string;
}) {
  const id = useId();
  return (
    <Streamdown
      mode="streaming"
      isAnimating={streaming}
      parseIncompleteMarkdown={streaming}
      remend={unfinishedMarks}
      remarkPlugins={remarkPlugins}
      rehypePlugins={[...safeRehypePlugins, ...rehypePlugins]}
      remarkRehypeOptions={{ clobberPrefix: `${id}-` }}
      components={components}
      controls={false}
      linkSafety={linkSafety}
      dir="auto"
      data-typing={streaming || undefined}
      className={cn(
        "space-y-[0] [&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
        className,
      )}
    >
      {streaming ? settledMarkdown(children) : children}
    </Streamdown>
  );
}
