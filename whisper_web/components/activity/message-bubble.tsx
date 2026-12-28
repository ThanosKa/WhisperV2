"use client";

import { cn } from "@whisper/ui/lib/cn";
import { CopyButton } from "@/components/activity/copy-button";
import { Markdown } from "@/components/activity/markdown";
import { stripSpeechTags } from "@/components/activity/speech-tags";

type MessageBubbleProps = {
  content: string | null;
  speaker: string | null | undefined;
  timestamp: number | null | undefined;
  showSpeaker: boolean;
};

const clockOf = (timestamp: number) =>
  new Date(timestamp * 1000).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });

const NUMBERED_LINE = /^([ \t]*\d+)([.)])(?=\s|$)/gm;

const keepSpokenNumber = (text: string) =>
  text.match(NUMBERED_LINE)?.length === 1
    ? text.replace(NUMBERED_LINE, "$1\\$2")
    : text;

const CODE_SURFACE =
  "[--code-foreground:var(--foreground)] [--code:var(--background)]";
const ON_BUBBLE =
  "[--border:color-mix(in_oklab,currentColor_22%,transparent)] [--muted:color-mix(in_oklab,currentColor_8%,transparent)]";
const ON_PRIMARY =
  "[--accent-text:var(--primary-foreground)] [--foreground:var(--primary-foreground)] [--muted-foreground:var(--primary-foreground)]";

export function MessageBubble({
  content,
  speaker,
  timestamp,
  showSpeaker,
}: MessageBubbleProps) {
  const isUser = speaker?.toLowerCase() === "me";
  const text = stripSpeechTags(content ?? "");

  return (
    <div
      className={cn(
        "group/msg flex",
        CODE_SURFACE,
        isUser ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "flex max-w-[85%] items-end gap-1.5 has-[.contain-inline-size]:w-full",
          isUser ? "flex-row-reverse" : "flex-row",
        )}
      >
        <div
          className={cn(
            "flex min-w-0 flex-col gap-1 has-[.contain-inline-size]:flex-1",
            isUser ? "items-end" : "items-start",
          )}
        >
          <div
            className={cn(
              "max-w-full rounded-2xl px-4 py-2.5 text-body has-[.contain-inline-size]:w-full",
              isUser
                ? "rounded-ee-md bg-primary text-primary-foreground"
                : "rounded-es-md bg-muted text-foreground",
            )}
          >
            {showSpeaker && speaker && !isUser && (
              <p className="mb-0.5 text-caption font-medium text-muted-foreground">
                {speaker}
              </p>
            )}
            <Markdown
              content={keepSpokenNumber(text)}
              className={cn(ON_BUBBLE, isUser && ON_PRIMARY)}
            />
          </div>
          {timestamp ? (
            <p className="px-1 text-caption text-muted-foreground tabular-nums">
              {clockOf(timestamp)}
            </p>
          ) : null}
        </div>

        <CopyButton text={text} look="bubble" />
      </div>
    </div>
  );
}
