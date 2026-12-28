"use client";

import { useState, Suspense } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@whisper/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyState,
} from "@whisper/ui/components/empty";
import { Skeleton } from "@whisper/ui/components/skeleton";
import { getSessionDetails } from "@/lib/api/conversations";
import { type SessionDetails } from "@/lib/api/types";
import { SessionTimelineCard } from "@/components/activity/session-timeline-card";
import { SessionTimelineDrawer } from "@/components/activity/session-timeline-drawer";
import { SessionHeader } from "@/components/activity/session-header";
import { SessionSummary } from "@/components/activity/session-summary";
import { QaList } from "@/components/activity/qa-list";
import { pairQuestions } from "@/components/activity/qa-pairs";
import { stripSpeechTags } from "@/components/activity/speech-tags";
import { sessionDisplay } from "@/components/activity/session-display";
import { useSessionDelete } from "@/components/activity/use-session-delete";
import { reportError } from "@/lib/report-error";

function SessionNotFound() {
  return (
    <div className="flex min-h-full items-center justify-center bg-background p-8">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchX />
          </EmptyMedia>
          <h1 className="text-title font-semibold text-balance text-foreground">
            Session not found
          </h1>
          <EmptyDescription>
            We couldn’t locate that session, it may have been removed.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link
            href="/activity"
            className={buttonVariants({ variant: "secondary" })}
          >
            Return to activity
          </Link>
        </EmptyContent>
      </Empty>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <output className="block min-h-full bg-background">
      <span className="sr-only">Loading...</span>
      <div
        aria-hidden
        className="mx-auto flex max-w-4xl animate-reveal-fade flex-col gap-6 px-4 py-12 [animation-delay:300ms] sm:px-8"
      >
        <div className="flex flex-col gap-3">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
        <Skeleton className="h-18 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    </output>
  );
}

type DetailsLoad =
  | { kind: "loading" }
  | { kind: "notFound" }
  | { kind: "failed" }
  | { kind: "loaded"; details: SessionDetails };

function SessionDetailsContent({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [load, setLoad] = useState<DetailsLoad>({ kind: "loading" });
  const [showTimeline, setShowTimeline] = useState(false);
  const sessionDelete = useSessionDelete({
    onDeleted: () => router.push("/activity"),
  });

  const read = () =>
    getSessionDetails(sessionId)
      .then((details) =>
        setLoad(details ? { kind: "loaded", details } : { kind: "notFound" }),
      )
      .catch((error: unknown) => {
        reportError({ context: "Failed to load session details", error });
        setLoad({ kind: "failed" });
      });

  useMountEffect(() => {
    void read();
  });

  switch (load.kind) {
    case "loading":
      return <DetailsSkeleton />;
    case "notFound":
      return <SessionNotFound />;
    case "failed":
      return (
        <div className="flex min-h-full items-center justify-center bg-background p-8">
          <EmptyState
            variant="error"
            title="Could not load this session."
            description="The Whisper desktop app did not answer."
            onRetry={() => {
              setLoad({ kind: "loading" });
              void read();
            }}
          />
        </div>
      );
    case "loaded":
      break;
    default: {
      const _exhaustive: never = load;
      return _exhaustive;
    }
  }

  const { details } = load;
  const { session } = details;
  const transcripts = details.transcripts.filter(({ text }) =>
    stripSpeechTags(text ?? ""),
  );
  const pairs = pairQuestions(details.ai_messages);
  const isMeeting = sessionDisplay(session).kind === "meeting";
  const isActiveSession = !session.ended_at;

  return (
    <>
      <div className="min-h-full bg-background text-foreground">
        <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-12 sm:px-8">
          <SessionHeader
            session={session}
            transcripts={transcripts}
            deleting={sessionDelete.deletingId !== null}
            onDelete={() => sessionDelete.ask(session.id)}
            onRenamed={(renamed) =>
              setLoad({
                kind: "loaded",
                details: { ...details, session: renamed },
              })
            }
            onNotFound={() => setLoad({ kind: "notFound" })}
          />

          {isMeeting && (transcripts.length > 0 || pairs.length > 0) && (
            <SessionTimelineCard
              onClick={() => setShowTimeline(true)}
              transcriptCount={transcripts.length}
              messageCount={pairs.length}
            />
          )}

          {isMeeting && (
            <SessionSummary
              isActiveSession={isActiveSession}
              insights={details.insights}
              summary={details.summary}
            />
          )}

          {pairs.length > 0 && <QaList pairs={pairs} />}
        </div>
      </div>

      <SessionTimelineDrawer
        isOpen={showTimeline}
        onClose={() => setShowTimeline(false)}
        transcripts={transcripts}
        pairs={pairs}
      />

      {sessionDelete.dialog}
    </>
  );
}

function SessionDetailsRoute() {
  const sessionId = useSearchParams().get("sessionId");
  if (!sessionId) return <SessionNotFound />;
  return <SessionDetailsContent key={sessionId} sessionId={sessionId} />;
}

export default function SessionDetailsPage() {
  return (
    <Suspense fallback={<DetailsSkeleton />}>
      <SessionDetailsRoute />
    </Suspense>
  );
}
