"use client";

import { useState } from "react";
import { Copy, Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { reportError } from "@/lib/report-error";
import { Markdown } from "@/components/activity/markdown";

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
  const [copied, setCopied] = useState(false);

  const filterSonioxTags = (text: string) => {
    if (!isTranscript) return text;
    return text
      .replace(/<end>/gi, "")
      .replace(/<noise>/gi, "")
      .trim();
  };

  const filteredContent = filterSonioxTags(content ?? "");

  const formatTime = (timestamp?: number | null) => {
    if (!timestamp) return "";
    return new Date(timestamp * 1000).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(filteredContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      reportError({ context: "Failed to copy message", error });
    }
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
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-foreground",
            )}
          >
            {isSpeaker && speaker && speaker.toLowerCase() !== "me" && (
              <p className="mb-1 text-xs font-semibold text-muted-foreground">
                {speaker}
              </p>
            )}
            {!isUser && !isSpeaker && (
              <div className="mb-1 flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-muted-foreground" />
                <p className="text-xs font-semibold text-muted-foreground">
                  Whisper
                </p>
              </div>
            )}
            {role === "assistant" && !isTranscript ? (
              <Markdown
                content={content ?? ""}
                className="prose-sm prose-gray max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
              />
            ) : (
              <p className="whitespace-pre-wrap wrap-break-word">
                {filteredContent}
              </p>
            )}
          </div>
          {timestamp && (
            <p
              className={cn(
                "text-xs font-medium text-muted-foreground",
                isUser ? "self-end" : "self-start",
              )}
            >
              {formatTime(timestamp)}
            </p>
          )}
        </div>

        <button
          onClick={() => void handleCopy()}
          className={cn(
            "opacity-0 transition-all duration-200 p-1.5 rounded-lg shrink-0",
            "group-hover/msg:opacity-100",
            copied
              ? "bg-tint-green text-tint-green-foreground"
              : "hover:bg-muted text-muted-foreground hover:text-foreground",
          )}
          title="Copy message"
        >
          {copied ? (
            <Check className="h-4 w-4" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}
