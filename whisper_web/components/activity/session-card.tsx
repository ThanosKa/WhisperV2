"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type Session } from "@/lib/api/types";
import { sessionDisplay } from "@/components/activity/session-display";
import { useToast } from "@/hooks/use-toast";
import { useSessionRename } from "@/components/activity/use-session-rename";

type SessionCardProps = {
  session: Session;
  onDelete: (id: Session["id"]) => void;
  deletingId: Session["id"] | null;
  onRenamed: (session: Session) => void;
};

const withoutNavigation = (action: () => void) => (e: React.MouseEvent) => {
  e.preventDefault();
  e.stopPropagation();
  action();
};

const focusInput = (input: HTMLInputElement | null) => {
  input?.focus();
};

export function SessionCard({
  session,
  onDelete,
  deletingId,
  onRenamed,
}: SessionCardProps) {
  const { toast } = useToast();
  const display = sessionDisplay(session);
  const rename = useSessionRename({
    session,
    onRenamed,
    onNotFound: () => toast({ title: "Session not found" }),
  });
  const { edit } = rename;

  return (
    <Link
      href={`/activity/details?sessionId=${session.id}`}
      className="relative block bg-surface p-6 shadow-xs border border-line hover:bg-canvas transition-colors cursor-pointer group"
    >
      <div className="flex justify-between items-start mb-3">
        <div className="min-w-0 flex-1">
          <div className="flex justify-between items-start">
            <div className="flex-1 min-w-0">
              {edit.kind !== "viewing" ? (
                <Input
                  ref={focusInput}
                  className="w-full bg-transparent border border-transparent p-0 h-auto text-lg font-medium text-ink hover:underline truncate block focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:outline-hidden md:text-lg"
                  value={edit.draft}
                  onChange={(e) => rename.change(e.target.value)}
                  placeholder="Enter title..."
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void rename.save();
                    if (e.key === "Escape") rename.cancel();
                  }}
                  onClick={(e) => e.preventDefault()}
                />
              ) : (
                <div className="text-lg font-medium text-ink hover:underline truncate block">
                  {display.title}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 ml-4 shrink-0">
              {edit.kind !== "viewing" ? (
                <>
                  <Button
                    onClick={withoutNavigation(() => void rename.save())}
                    size="sm"
                    disabled={edit.kind === "saving" || !edit.draft.trim()}
                  >
                    {edit.kind === "saving" ? "Saving..." : "Save"}
                  </Button>
                  <Button
                    onClick={withoutNavigation(rename.cancel)}
                    variant="outline"
                    size="sm"
                    disabled={edit.kind === "saving"}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    onClick={withoutNavigation(rename.start)}
                    variant="outline"
                    size="sm"
                  >
                    Edit
                  </Button>
                  <Button
                    onClick={withoutNavigation(() => onDelete(session.id))}
                    variant="destructive"
                    size="sm"
                    disabled={deletingId === session.id}
                  >
                    {deletingId === session.id ? "Deleting..." : "Delete"}
                  </Button>
                </>
              )}
            </div>
          </div>
          <div className="text-sm text-ink-subtle">
            {display.started?.dateTime}
          </div>
        </div>
      </div>
      <span
        className={`capitalize inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${display.tint} ${display.ink}`}
      >
        <display.Icon className="h-3 w-3" />
        {display.label}
      </span>
    </Link>
  );
}
