"use client";

import { LoadMoreSentinel } from "@/components/shared/load-more-sentinel";
import { Loader2 } from "lucide-react";
import { type Session } from "@/lib/api/types";
import { TryAgain } from "@/components/shared/try-again";
import { type PagedList } from "@/hooks/use-paged-list";
import { SessionCard } from "./session-card";
import { type ActivityTab } from "./use-activity-sessions";

const EMPTY_STATES = {
  meetings: {
    title: "No meetings yet",
    description:
      "Start a meeting in the desktop app using the Listen feature to see your meeting transcripts and summaries here.",
  },
  questions: {
    title: "No questions yet",
    description:
      "Ask questions in the desktop app to see your Q&A history here.",
  },
} satisfies Record<ActivityTab, { title: string; description: string }>;

function EmptyState({ type }: { type: ActivityTab }) {
  const content = EMPTY_STATES[type];

  return (
    <div className="text-center bg-surface rounded-lg p-12">
      <h3 className="text-2xl font-semibold text-ink mb-3">{content.title}</h3>
      <p className="text-ink-subtle">{content.description}</p>
    </div>
  );
}

type SessionListProps = {
  type: ActivityTab;
  list: PagedList;
  onReachEnd: () => void;
  onRetry: () => void;
  deletingId: Session["id"] | null;
  onDelete: (id: Session["id"]) => void;
  onRenamed: (session: Session) => void;
};

export function SessionList({
  type,
  list,
  onReachEnd,
  onRetry,
  deletingId,
  onDelete,
  onRenamed,
}: SessionListProps) {
  switch (list.kind) {
    case "idle":
    case "loading":
      return (
        <div className="flex flex-col items-center justify-center py-16">
          <Loader2 className="h-8 w-8 text-ink-faint animate-spin mb-4" />
          <p className="text-ink-muted">Loading your activity...</p>
        </div>
      );
    case "failed":
      return (
        <div className="bg-surface rounded-lg p-12">
          <TryAgain
            message={`Could not load your ${type}.`}
            onRetry={onRetry}
          />
        </div>
      );
    case "ready":
    case "loadingMore":
      break;
    default: {
      const _exhaustive: never = list;
      return _exhaustive;
    }
  }
  if (list.items.length === 0) return <EmptyState type={type} />;

  return (
    <div className="space-y-4">
      {list.items.map((session) => (
        <SessionCard
          key={session.id}
          session={session}
          onDelete={onDelete}
          deletingId={deletingId}
          onRenamed={onRenamed}
        />
      ))}
      {list.kind === "loadingMore" && (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 text-ink-faint animate-spin" />
        </div>
      )}
      {list.nextOffset === null ? (
        <div className="text-center py-8 text-ink-subtle text-sm">End.</div>
      ) : (
        <LoadMoreSentinel testId={`${type}-sentinel`} onVisible={onReachEnd} />
      )}
    </div>
  );
}
