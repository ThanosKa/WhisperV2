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
      className={cn(
        "flex gap-3 mb-4 group/msg",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "flex items-end gap-2.5",
          isUser ? "flex-row-reverse" : "flex-row",
        )}
      >
        <div className="flex flex-col items-start gap-1">
          <div
            className={cn(
              "relative max-w-xs rounded-2xl px-5 py-3 text-sm leading-relaxed",
              isUser
                ? "bg-bubble-user text-on-solid"
                : "bg-bubble-other text-ink",
            )}
          >
            {isSpeaker && speaker && speaker.toLowerCase() !== "me" && (
              <p className="mb-1 text-xs font-semibold text-ink-muted">
                {speaker}
              </p>
            )}
            {!isUser && !isSpeaker && (
              <div className="mb-1 flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-ink-subtle" />
                <p className="text-xs font-semibold text-ink-muted">Whisper</p>
              </div>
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
            <p
              className={cn(
                "text-xs font-medium text-ink-subtle",
                isUser ? "self-end" : "self-start",
              )}
            >
              {formatTime(timestamp)}
            </p>
          ) : null}
        </div>

        <CopyButton text={filteredContent} look="bubble" />
      </div>
    </div>
  );
}
