import { useRef } from "react";
import { AssistantMessage } from "@whisper/ui/components/assistant-message";
import { Shimmer } from "@whisper/ui/components/shimmer";
import type { Citation } from "@/shared/ask-thread";
import type { ScreenshotData } from "@/shared/ipc-types";
import { Markdown } from "@/renderer/shared/markdown/markdown";
import { messageCopyText } from "./ask-text";
import { ScreenshotIndicator } from "./screenshot-indicator";

const ENTER = "motion-safe:animate-reveal-fade";

const openSource = ({ url }: { url: string }) => {
  window.api.app.openExternal(url).catch(() => undefined);
};

const hostOf = ({ url }: { url: string }): string | undefined => {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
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
      className={ENTER}
      copyText={() => messageCopyText({ text, sources: null })}
      footer={
        screenshot !== null && <ScreenshotIndicator screenshot={screenshot} />
      }
    >
      {text}
    </AssistantMessage>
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
    <AssistantMessage
      author={{ name: "Whisper" }}
      status={done ? "done" : "streaming"}
      className={ENTER}
      bodyRef={(element) => {
        content.current = element;
        contentRef({ id, element });
      }}
      copyText={() =>
        messageCopyText({ text: content.current?.textContent ?? "", sources })
      }
      sources={sources?.map((citation) => ({
        id: citation.url,
        title: citation.title.trim() || citation.url,
        url: citation.url,
        domain: hostOf({ url: citation.url }),
      }))}
      onOpenSource={openSource}
    >
      <div className="msg-content">
        <Markdown text={text} citations={links} />
      </div>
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

export function InterruptedLine() {
  return (
    <div
      className={`border-t border-border pt-2 text-caption text-muted-foreground ${ENTER}`}
    >
      Interrupted
    </div>
  );
}
