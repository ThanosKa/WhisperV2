"use client";

import { ChevronRight, PanelRightOpen } from "lucide-react";
import { Badge } from "@whisper/ui/components/badge";
import { countOf } from "@/lib/count";

type SessionTimelineCardProps = {
  onClick: () => void;
  transcriptCount?: number;
  messageCount?: number;
};

export function SessionTimelineCard({
  onClick,
  transcriptCount = 0,
  messageCount = 0,
}: SessionTimelineCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-transparent bg-card p-4 text-start text-card-foreground shadow-card transition-[background-color] hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground shadow-control"
      >
        <PanelRightOpen className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body font-medium text-foreground">
          Timeline & Questions
        </span>
        <span className="text-small text-muted-foreground">
          Review the transcript and questions
        </span>
      </span>
      <span className="hidden shrink-0 flex-wrap items-center gap-1.5 sm:flex">
        {transcriptCount > 0 && (
          <Badge>
            {countOf({
              count: transcriptCount,
              one: "transcript",
              many: "transcripts",
            })}
          </Badge>
        )}
        {messageCount > 0 && (
          <Badge>
            {countOf({
              count: messageCount,
              one: "question",
              many: "questions",
            })}
          </Badge>
        )}
      </span>
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </button>
  );
}
