"use client";

import { Sparkles } from "lucide-react";
import { cn } from "@whisper/ui/lib/cn";
import { CopyButton } from "@/components/activity/copy-button";
import { Markdown } from "@/components/activity/markdown";

const stripSpeechTags = (text: string) =>
  text
    .replace(/<end>/gi, "")
    .replace(/<noise>/gi, "")
    .replace(/^\s*<[^>]*>\s*$/gm, "")
    .trim();

type MessageBubbleProps = {
  content: string | null;
  role?: string | null;
  speaker?: string | null | undefined;
  timestamp?: number | null;
  isTranscript?: boolean;
};

export function MessageBubble({
  content,
  role = "assistant",
  speaker,
  timestamp,
  isTranscript = false,
}: MessageBubbleProps) {
  const isUser = role === "user" || (speaker && speaker.toLowerCase() === "me");
  const isSpeaker = isTranscript && speaker;

  const filteredContent = isTranscript
    ? stripSpeechTags(content ?? "")
    : (content ?? "");

  const formatTime = (timestamp?: number | null) => {
    if (!timestamp) return "";
    return new Date(timestamp * 1000).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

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
            {isSpeaker && speaker && speaker.toLowerCase() !== "me" && (
              <p className="mb-0.5 text-caption font-medium text-muted-foreground">
                {speaker}
              </p>
            )}
            {!isUser && !isSpeaker && (
              <p className="mb-0.5 flex items-center gap-1 text-caption font-medium text-muted-foreground">
                <Sparkles aria-hidden className="size-3" />
                Whisper
              </p>
            )}
            {role === "assistant" && !isTranscript ? (
              <Markdown
                content={content ?? ""}
                className="[&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
              />
            ) : (
              <p className="whitespace-pre-wrap wrap-break-word">
                {filteredContent}
              </p>
            )}
          </div>
          {timestamp ? (
            <p className="px-1 text-caption text-muted-foreground tabular-nums">
              {formatTime(timestamp)}
            </p>
          ) : null}
        </div>

        <CopyButton text={filteredContent} look="bubble" />
      </div>
    </div>
  );
}
