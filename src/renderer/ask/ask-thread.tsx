import { useRef, useState } from "react";
import type { Citation } from "@/shared/ask-thread";
import type { ScreenshotData } from "@/shared/ipc-types";
import { Markdown } from "@/renderer/shared/markdown/markdown";
import { ResetAfter } from "@/renderer/shared/reset-after";
import { CheckIcon, CopyIcon, GlobeIcon } from "./ask-icons";
import { messageCopyText } from "./ask-text";
import { ScreenshotIndicator } from "./screenshot-indicator";

const MESSAGE =
  "group relative mb-2.5 flex motion-safe:animate-ask-message-in items-start gap-2 pb-7";
const QUESTION = `${MESSAGE} justify-end`;
const ANSWER = `${MESSAGE} flex-col justify-start`;
const CONTENT = "msg-content my-1.5 overflow-visible";

const COPY_BUTTON =
  "pointer-events-none absolute bottom-0 left-0 z-10 size-6 cursor-pointer items-center justify-center rounded-old-sm border border-white-a30 bg-black-a80 p-1 opacity-0 [transition:opacity_var(--transition-duration-old-base)_var(--ease-css),background-color_var(--transition-duration-old-fast)_var(--ease-css)] group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 hover:bg-black-a90";
const COPY_ICON =
  "pointer-events-none size-3 text-white-a90 transition-[opacity,scale] duration-(--transition-duration-old-base) ease-css";

const COPIED_FOR_MS = 1500;

function MessageCopyButton({
  visible,
  text,
  sources,
}: {
  visible: boolean;
  text: () => string;
  sources: Citation[] | null;
}) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    const copyText = messageCopyText({ text: text(), sources });
    if (copyText === null) return;
    void navigator.clipboard.writeText(copyText).then(
      () => setCopied(true),
      () => undefined,
    );
  };

  return (
    <>
      {copied && (
        <ResetAfter ms={COPIED_FOR_MS} onElapsed={() => setCopied(false)} />
      )}
      <button
        type="button"
        className={`${COPY_BUTTON} ${visible ? "flex" : "hidden"}`}
        aria-label="Copy message"
        onClick={copy}
      >
        <CopyIcon
          className={`${COPY_ICON} ${copied ? "scale-50 opacity-0" : ""}`}
          width={12}
          height={12}
        />
        <CheckIcon
          className={`${COPY_ICON} absolute ${copied ? "scale-100 opacity-100" : "scale-50 opacity-0"}`}
          width={12}
          height={12}
        />
      </button>
    </>
  );
}

export function QuestionMessage({
  text,
  screenshot,
}: {
  text: string;
  screenshot: ScreenshotData | null;
}) {
  return (
    <div className={QUESTION}>
      <div className="flex flex-col items-end">
        <div
          className={`${CONTENT} max-w-75 rounded-old-xl border border-white-a15 bg-white-a5 px-3 py-2 break-words text-white-a95`}
        >
          {text}
        </div>
        {screenshot !== null && <ScreenshotIndicator screenshot={screenshot} />}
      </div>
      <MessageCopyButton visible text={() => text} sources={null} />
    </div>
  );
}

function Sources({ sources }: { sources: Citation[] }) {
  const open = ({ url }: { url: string }) =>
    window.api.app.openExternal(url).catch(() => undefined);

  return (
    <div className="mt-4 w-full animate-ask-sources-in border-t border-old-border pt-3">
      <div className="mb-2 text-old-caption font-semibold tracking-[0.5px] text-old-foreground uppercase">
        Sources
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">
        {sources.map((citation) => {
          const hostname = new URL(citation.url).hostname;
          return (
            <button
              type="button"
              key={citation.url}
              aria-label={`${citation.title}, ${hostname}`}
              className="plain-button flex max-w-50 flex-none cursor-pointer items-center gap-2 text-left rounded-old-lg border border-old-border bg-white-a5 px-2.5 py-1.5 transition-all duration-(--transition-duration-old-base) ease-css hover:border-white-a20 hover:bg-old-border"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void open({ url: citation.url });
              }}
            >
              <GlobeIcon
                className="size-4 shrink-0 text-zinc-400"
                width={16}
                height={16}
              />
              <div className="flex min-w-0 flex-col">
                <div className="truncate text-old-caption font-medium text-white-a90">
                  {citation.title}
                </div>
                <div className="truncate text-tiny text-zinc-400">
                  {hostname}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AnswerMessage({
  id,
  text,
  done,
  sources,
  links,
  contentRef,
}: {
  id: number;
  text: string;
  done: boolean;
  sources: Citation[] | null;
  links: Citation[];
  contentRef: ({
    id,
    element,
  }: {
    id: number;
    element: HTMLDivElement | null;
  }) => void;
}) {
  const content = useRef<HTMLDivElement | null>(null);
  return (
    <div className={ANSWER}>
      <div
        ref={(element) => {
          content.current = element;
          contentRef({ id, element });
        }}
        className={`${CONTENT} box-border`}
      >
        <Markdown text={text} citations={links} />
      </div>
      <MessageCopyButton
        visible={done}
        text={() => content.current?.textContent ?? ""}
        sources={sources}
      />
      {sources !== null && <Sources sources={sources} />}
    </div>
  );
}

export function StatusLine({ text }: { text: string }) {
  return (
    <div className={ANSWER} aria-hidden="true">
      <div
        key={text}
        className={`${CONTENT} box-border w-full max-w-full animate-ask-status-in truncate text-reading text-zinc-400`}
      >
        <span className="ask-shiny motion-safe:animate-ask-shiny">{text}</span>
      </div>
    </div>
  );
}

export function InterruptedLine() {
  return (
    <div className="mt-4 animate-ask-interrupted-in border-t border-white-a20 pt-2 text-start text-old-caption text-white-a50 opacity-0">
      Interrupted
    </div>
  );
}
