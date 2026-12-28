"use client";

import { MessageSquare, Mic } from "lucide-react";
import { EmptyState } from "@whisper/ui/components/empty";
import { Skeleton } from "@whisper/ui/components/skeleton";
import { LoadMoreFailed } from "@/components/shared/load-more-failed";
import { LoadMoreSentinel } from "@/components/shared/load-more-sentinel";
import { type Session } from "@/lib/api/types";
import { type PagedList } from "@/hooks/use-paged-list";
import { SessionCard } from "./session-card";
import { type ActivityTab } from "./use-activity-sessions";

const EMPTY_STATES = {
  meetings: {
    icon: <Mic />,
    title: "No meetings yet",
    description:
      "Start a meeting in the desktop app using the Listen feature to see your meeting transcripts and summaries here.",
  },
  questions: {
    icon: <MessageSquare />,
    title: "No questions yet",
    description:
      "Ask questions in the desktop app to see your Q&A history here.",
  },
} satisfies Record<
  ActivityTab,
  { icon: React.ReactNode; title: string; description: string }
>;

function RowSkeleton() {
  return (
    <div aria-hidden className="flex min-h-14 flex-col gap-2 px-3 py-2.5">
      <Skeleton className="h-4 w-1/2" />
      <div className="flex items-center gap-2">
        <Skeleton className="h-5 w-20 rounded-full" />
        <Skeleton className="h-3 w-32" />
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <output className="flex animate-reveal-fade flex-col p-1 [animation-delay:300ms]">
      <span className="sr-only">Loading your activity...</span>
      <RowSkeleton />
      <RowSkeleton />
      <RowSkeleton />
    </output>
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
      return <ListSkeleton />;
    case "failed":
      return (
        <EmptyState
          variant="error"
          title={`Could not load your ${type}.`}
          description="The Whisper desktop app did not answer."
          headingLevel={3}
          onRetry={onRetry}
        />
      );
    case "ready":
    case "loadingMore":
    case "moreFailed":
      break;
    default: {
      const _exhaustive: never = list;
      return _exhaustive;
    }
  }
  if (list.items.length === 0 && list.nextOffset === null)
    return (
      <EmptyState
        variant="first-use"
        headingLevel={3}
        {...EMPTY_STATES[type]}
      />
    );

  return (
    <div className="p-1">
      <ul className="flex flex-col">
        {list.items.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            onDelete={onDelete}
            deletingId={deletingId}
            onRenamed={onRenamed}
          />
        ))}
      </ul>
      {list.kind === "loadingMore" && (
        <output className="block">
          <span className="sr-only">Loading more...</span>
          <RowSkeleton />
        </output>
      )}
      {list.kind === "moreFailed" ? (
        <LoadMoreFailed what={type} onRetry={onRetry} />
      ) : list.nextOffset === null ? (
        <p className="py-4 text-center text-small text-muted-foreground">
          End.
        </p>
      ) : (
        <LoadMoreSentinel testId={`${type}-sentinel`} onVisible={onReachEnd} />
      )}
    </div>
  );
}
