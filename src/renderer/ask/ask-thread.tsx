import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AssistantMessage } from "@whisper/ui/components/assistant-message";
import { Button } from "@whisper/ui/components/button";
import { Reasoning } from "@whisper/ui/components/reasoning";
import { Separator } from "@whisper/ui/components/separator";
import { Shimmer } from "@whisper/ui/components/shimmer";
import type { Citation } from "@/shared/ask-thread";
import type { ScreenshotData } from "@/shared/ipc-types";
import { Markdown } from "@/renderer/shared/markdown/markdown";
import { messageCopyText, sourceCards } from "./ask-text";
import type { ShownPart } from "./ask-state";
import { QuestionEditor } from "./question-editor";
import { ScreenshotIndicator } from "./screenshot-indicator";
import { StepsRow } from "./steps-row";

const ENTER = "motion-safe:animate-reveal-fade";

const openSource = ({ url }: { url: string }) => {
  window.api.app.openExternal(url).catch(() => undefined);
};

export function QuestionMessage({
  text,
  screenshot,
  dropsLater,
  onAskAgain,
}: {
  text: string;
  screenshot: ScreenshotData | null;
  dropsLater: boolean;
  onAskAgain: ({ text }: { text: string }) => void;
}) {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);

  const stopEditing = () => {
    flushSync(() => setEditing(false));
    editButton.current?.focus();
  };

  if (editing)
    return (
      <QuestionEditor
        text={text}
        dropsLater={dropsLater}
        onSend={onAskAgain}
        onCancel={stopEditing}
      />
    );
  return (
    <AssistantMessage
      from="user"
      onEdit={() => setEditing(true)}
      editButtonRef={editButton}
      copyText={() => messageCopyText({ text, sources: null })}
      footer={
        screenshot !== null && <ScreenshotIndicator screenshot={screenshot} />
      }
    >
      {text}
    </AssistantMessage>
  );
}

export function ThinkingMessage({
  text,
  live,
  durationMs,
}: {
  text: string;
  live: boolean;
  durationMs: number | null;
}) {
  return (
    <Reasoning
      status={live ? "thinking" : "done"}
      durationMs={durationMs ?? undefined}
      className={`-ms-2 ${ENTER}`}
    >
      {text}
    </Reasoning>
  );
}

const readText = (content: Element): string => {
  const copy = document.createElement("div");
  copy.append(content.cloneNode(true));
  for (const control of copy.querySelectorAll("[data-not-copied]"))
    control.remove();
  for (const cell of copy.querySelectorAll(":is(th, td):not(:last-child)"))
    cell.append("\t");
  for (const row of copy.querySelectorAll("tr")) row.append("\n");
  for (const block of copy.querySelectorAll(".msg-content > *"))
    block.append("\n");
  return copy.textContent.trim();
};

export const answerText = (element: HTMLElement | null | undefined): string =>
  Array.from(element?.querySelectorAll(".msg-content") ?? [], readText).join(
    "\n\n",
  );

export function AnswerMessage({
  id,
  parts,
  typing,
  done,
  sources,
  links,
  contentRef,
  onRetry,
}: {
  id: number;
  parts: ShownPart[];
  typing: boolean;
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
  onRetry: (() => void) | undefined;
}) {
  const content = useRef<HTMLDivElement | null>(null);
  const hasText = parts.some(({ kind }) => kind === "text");
  return (
    <AssistantMessage
      author={null}
      status={done ? "done" : "streaming"}
      className={ENTER}
      bodyRef={(element) => {
        content.current = element;
        contentRef({ id, element });
      }}
      caret={false}
      copyText={
        hasText
          ? () =>
              messageCopyText({ text: answerText(content.current), sources })
          : undefined
      }
      onRetry={onRetry}
      sources={sources ? sourceCards({ sources }) : undefined}
      onOpenSource={openSource}
    >
      {parts.map((part, index) => {
        const typed = typing && index === parts.length - 1;
        return part.kind === "text" ? (
          <Markdown
            key={`text-${part.at}`}
            text={part.text}
            citations={links}
            streaming={typed}
          />
        ) : (
          <StepsRow
            key={`steps-${part.at}`}
            steps={part.steps}
            live={part.live}
          />
        );
      })}
    </AssistantMessage>
  );
}

export function StatusLine({ text }: { text: string }) {
  return (
    <div
      key={text}
      aria-hidden="true"
      className={`truncate text-small ${ENTER}`}
    >
      <Shimmer>{text}</Shimmer>
    </div>
  );
}

export function SummarizedLine() {
  return <Separator className={ENTER}>Earlier messages summarized</Separator>;
}

export function InterruptedLine({
  onRetry,
}: {
  onRetry: (() => void) | undefined;
}) {
  return (
    <div
      className={`flex min-h-8 items-center justify-between gap-2 border-t border-border pt-2 text-caption text-muted-foreground ${ENTER}`}
    >
      Interrupted
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
