"use client";

import { useState, Suspense } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { getSessionDetails } from "@/lib/api/conversations";
import { type SessionDetails } from "@/lib/api/types";
import { TranscriptViewer } from "@/components/activity/transcript-viewer";
import { TranscriptSidebar } from "@/components/activity/transcript-sidebar";
import { SessionHeader } from "@/components/activity/session-header";
import { SessionSummary } from "@/components/activity/session-summary";
import { QaList } from "@/components/activity/qa-list";
import { pairQuestions } from "@/components/activity/qa-pairs";
import { sessionDisplay } from "@/components/activity/session-display";
import { useSessionDelete } from "@/components/activity/use-session-delete";
import { LoadingScreen } from "@/components/shared/loading-screen";
import { TryAgain } from "@/components/shared/try-again";
import { reportError } from "@/lib/report-error";

function SessionNotFound() {
  return (
    <div className="min-h-screen bg-session-backdrop flex items-center justify-center">
      <div className="max-w-xl rounded-3xl border border-session-line/60 bg-surface/90 px-8 py-10 text-center shadow-session-notice backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 duration-500">
        <h2 className="text-xl font-semibold text-session-ink">
          Session not found
        </h2>
        <p className="mt-3 text-sm text-session-ink-subtle">
          We couldn’t locate that session, it may have been removed.
        </p>
        <Link
          href="/activity"
          className="mt-6 inline-block text-sm font-medium text-session-link hover:text-session-link-hover"
        >
          Return to activity
        </Link>
      </div>
    </div>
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
  const [showTranscriptSidebar, setShowTranscriptSidebar] = useState(false);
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
      return <LoadingScreen />;
    case "notFound":
      return <SessionNotFound />;
    case "failed":
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center">
          <TryAgain
            message="Could not load this session."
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
  const { session, transcripts, ai_messages: askMessages } = details;
  const pairs = pairQuestions(askMessages);
  const isMeeting = sessionDisplay(session).kind === "meeting";
  const isActiveSession = !session.ended_at;

  return (
    <>
      <div className="min-h-screen bg-linear-to-br from-session-canvas via-info-wash/30 to-session-well text-session-ink">
        <div className="mx-auto flex max-w-4xl flex-col gap-10 px-6 pb-16 pt-8">
          <section className="rounded-lg border border-session-line bg-surface px-6 py-6">
            <div className="space-y-8">
              <SessionHeader
                session={session}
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

              {isMeeting &&
                (transcripts.length > 0 || askMessages.length > 0) && (
                  <div>
                    <TranscriptViewer
                      onClick={() => setShowTranscriptSidebar(true)}
                      transcriptCount={transcripts.length}
                      messageCount={pairs.length}
                    />
                  </div>
                )}

              {isMeeting && (
                <SessionSummary
                  isActiveSession={isActiveSession}
                  insights={details.insights}
                  summary={details.summary}
                />
              )}

              {askMessages.length > 0 && <QaList pairs={pairs} />}
            </div>
          </section>
        </div>
      </div>

      <TranscriptSidebar
        isOpen={showTranscriptSidebar}
        onClose={() => setShowTranscriptSidebar(false)}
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
    <Suspense fallback={<LoadingScreen background="bg-session-loading" />}>
      <SessionDetailsRoute />
    </Suspense>
  );
}
