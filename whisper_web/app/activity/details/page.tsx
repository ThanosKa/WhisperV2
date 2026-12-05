"use client";

import { useState, Suspense } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  getSessionDetails,
  deleteSession,
  updateSessionTitle,
} from "@/lib/api/conversations";
import { type SessionDetails } from "@/lib/api/types";
import { useToast } from "@/hooks/use-toast";
import { TranscriptViewer } from "@/components/activity/transcript-viewer";
import { TranscriptSidebar } from "@/components/activity/transcript-sidebar";
import { SessionHeader } from "@/components/activity/session-header";
import { SessionSummary } from "@/components/activity/session-summary";
import { QaList } from "@/components/activity/qa-list";
import { reportError } from "@/lib/report-error";

function LoadingScreen({ background }: { background: string }) {
  return (
    <div
      className={`min-h-screen ${background} flex items-center justify-center`}
    >
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-ink-muted mx-auto"></div>
        <p className="mt-4 text-ink-muted">Loading...</p>
      </div>
    </div>
  );
}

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

function SessionDetailsLoader({
  sessionId,
  onLoading,
  onLoaded,
}: {
  sessionId: string;
  onLoading: () => void;
  onLoaded: (details: SessionDetails | null) => void;
}) {
  useMountEffect(() => {
    const fetchDetails = async () => {
      onLoading();
      const details = await getSessionDetails(sessionId).catch(
        (error: unknown) => {
          reportError({ context: "Failed to load session details", error });
          return null;
        },
      );
      onLoaded(details);
    };
    void fetchDetails();
  });
  return null;
}

function SessionDetailsContent() {
  const [sessionDetails, setSessionDetails] = useState<SessionDetails | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("sessionId");
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [savingTitle, setSavingTitle] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [copiedMessages, setCopiedMessages] = useState<Set<string>>(new Set());
  const [showTranscriptSidebar, setShowTranscriptSidebar] = useState(false);
  const { toast } = useToast();

  const showLoadedDetails = (details: SessionDetails | null) => {
    if (details) {
      setSessionDetails(details);
      setNewTitle(details.session.title || "");
    }
    setIsLoading(false);
  };

  const handleDelete = async () => {
    if (!sessionId) return;
    setDeleting(true);
    try {
      const result = await deleteSession(sessionId);
      toast({
        title: { deleted: "Activity deleted", notFound: "Session not found" }[
          result
        ],
      });
      router.push("/activity");
    } catch {
      toast({ title: "Error", variant: "destructive" });
      setDeleting(false);
    }
  };

  const handleSaveTitle = async () => {
    if (!sessionId || savingTitle) return;
    const t = (newTitle || "").trim();
    if (!t) return;

    setSavingTitle(true);
    try {
      const result = await updateSessionTitle({ sessionId, title: t });
      switch (result) {
        case "renamed":
          setSessionDetails((prev) =>
            prev ? { ...prev, session: { ...prev.session, title: t } } : prev,
          );
          setEditingTitle(false);
          toast({ title: "Title updated" });
          break;
        case "notFound":
          setSessionDetails(null);
          break;
        default: {
          const _exhaustive: never = result;
          return _exhaustive;
        }
      }
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
    setSavingTitle(false);
  };

  const handleCancelEdit = () => {
    setEditingTitle(false);
    setNewTitle(sessionDetails?.session.title || "");
  };

  const handleCopyToClipboard = async ({
    text,
    messageId,
  }: {
    text: string;
    messageId: string;
  }) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessages((prev) => new Set(prev).add(messageId));

      setTimeout(() => {
        setCopiedMessages((prev) => {
          const newSet = new Set(prev);
          newSet.delete(messageId);
          return newSet;
        });
      }, 2000);

      toast({ title: "Copied to clipboard" });
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const askMessages = sessionDetails?.ai_messages ?? [];
  const transcripts = sessionDetails?.transcripts ?? [];
  const userAskMessages = askMessages.filter(
    (message) => message.role === "user",
  );

  const loader = sessionId ? (
    <SessionDetailsLoader
      key={sessionId}
      sessionId={sessionId}
      onLoading={() => setIsLoading(true)}
      onLoaded={showLoadedDetails}
    />
  ) : null;

  if (isLoading) {
    return (
      <>
        {loader}
        <LoadingScreen background="bg-canvas" />
      </>
    );
  }

  if (!sessionDetails) {
    return (
      <>
        {loader}
        <SessionNotFound />
      </>
    );
  }

  const isMeeting = sessionDetails.session.session_type === "listen";
  const isActiveSession = !sessionDetails.session.ended_at;

  return (
    <>
      {loader}
      <div className="min-h-screen bg-linear-to-br from-session-canvas via-info-wash/30 to-session-well text-session-ink">
        <div className="mx-auto flex max-w-4xl flex-col gap-10 px-6 pb-16 pt-8">
          <section className="rounded-lg border border-session-line bg-surface px-6 py-6">
            <div className="space-y-8">
              <SessionHeader
                session={sessionDetails.session}
                editingTitle={editingTitle}
                savingTitle={savingTitle}
                deleting={deleting}
                newTitle={newTitle}
                onTitleChange={setNewTitle}
                onStartEdit={() => setEditingTitle(true)}
                onSaveTitle={() => void handleSaveTitle()}
                onCancelEdit={handleCancelEdit}
                onDelete={() => setShowDeleteConfirm(true)}
              />

              {isMeeting &&
                (transcripts.length > 0 || askMessages.length > 0) && (
                  <div>
                    <TranscriptViewer
                      onClick={() => setShowTranscriptSidebar(true)}
                      transcriptCount={transcripts.length}
                      messageCount={userAskMessages.length}
                    />
                  </div>
                )}

              {isMeeting && (
                <SessionSummary
                  isActiveSession={isActiveSession}
                  insights={sessionDetails.insights}
                  summary={sessionDetails.summary}
                />
              )}

              {askMessages.length > 0 && (
                <QaList
                  messages={askMessages}
                  copiedMessages={copiedMessages}
                  onCopy={(args) => void handleCopyToClipboard(args)}
                />
              )}
            </div>
          </section>
        </div>
      </div>

      <TranscriptSidebar
        isOpen={showTranscriptSidebar}
        onClose={() => setShowTranscriptSidebar(false)}
        transcripts={transcripts}
        aiMessages={askMessages}
      />

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title="Delete"
        description="Are you sure you want to delete this activity? This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="destructive"
        loading={deleting}
        onConfirm={() => {
          void handleDelete();
          setShowDeleteConfirm(false);
        }}
      />
    </>
  );
}

export default function SessionDetailsPage() {
  return (
    <Suspense fallback={<LoadingScreen background="bg-session-loading" />}>
      <SessionDetailsContent />
    </Suspense>
  );
}
