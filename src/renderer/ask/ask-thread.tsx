import { useRef } from "react";
import { AssistantMessage } from "@whisper/ui/components/assistant-message";
import { Reasoning } from "@whisper/ui/components/reasoning";
import { Separator } from "@whisper/ui/components/separator";
import { Shimmer } from "@whisper/ui/components/shimmer";
import type { Citation } from "@/shared/ask-thread";
import type { ScreenshotData } from "@/shared/ipc-types";
import { Markdown } from "@/renderer/shared/markdown/markdown";
import { messageCopyText, sourceCards } from "./ask-text";
import type { ShownPart } from "./ask-state";
import { ScreenshotIndicator } from "./screenshot-indicator";
import { StepsRow } from "./steps-row";

const ENTER = "motion-safe:animate-reveal-fade";

const openSource = ({ url }: { url: string }) => {
  window.api.app.openExternal(url).catch(() => undefined);
};

export function QuestionMessage({
  text,
  screenshot,
}: {
  text: string;
  screenshot: ScreenshotData | null;
}) {
  return (
    <AssistantMessage
      from="user"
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

export const answerText = (element: HTMLElement | null | undefined): string =>
  Array.from(
    element?.querySelectorAll(".msg-content") ?? [],
    ({ textContent }) => textContent.trim(),
  ).join("\n\n");

export function AnswerMessage({
  id,
  parts,
  typing,
  done,
  sources,
  links,
  contentRef,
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
      sources={sources ? sourceCards({ sources }) : undefined}
      onOpenSource={openSource}
    >
      {parts.map((part, index) =>
        part.kind === "text" ? (
          <div
            key={`text-${part.at}`}
            className="msg-content"
            data-typing={(typing && index === parts.length - 1) || undefined}
          >
            <Markdown text={part.text} citations={links} />
          </div>
        ) : (
          <StepsRow
            key={`steps-${part.at}`}
            steps={part.steps}
            live={part.live}
          />
        ),
      )}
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

export function InterruptedLine() {
  return (
    <div
      className={`border-t border-border pt-2 text-caption text-muted-foreground ${ENTER}`}
    >
      Interrupted
    </div>
  );
}
