"use client";

import { cn } from "@whisper/ui/lib/cn";
import { CopyButton } from "@/components/activity/copy-button";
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
      className={cn("group/msg flex", isUser ? "justify-end" : "justify-start")}
    >
      <div
        className={cn(
          "flex max-w-[85%] items-end gap-1.5",
          isUser ? "flex-row-reverse" : "flex-row",
        )}
      >
        <div
          className={cn(
            "flex min-w-0 flex-col gap-1",
            isUser ? "items-end" : "items-start",
          )}
        >
          <div
            className={cn(
              "rounded-2xl px-4 py-2.5 text-body",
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
            <p dir="auto" className="whitespace-pre-wrap wrap-anywhere">
              {text}
            </p>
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
