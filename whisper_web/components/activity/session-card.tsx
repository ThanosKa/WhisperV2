"use client";

import { useState } from "react";
import Link from "next/link";
import { Mic, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateSessionTitle } from "@/lib/api/conversations";
import { type Session } from "@/lib/api/types";
import { useToast } from "@/hooks/use-toast";

type SessionCardProps = {
  session: Session;
  onDelete: (id: string) => void;
  deletingId: string | null;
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
  const typeLabel = session.session_type === "listen" ? "Meeting" : "Question";
  const TypeIcon = session.session_type === "listen" ? Mic : MessageSquare;
  const typeColor =
    session.session_type === "listen"
      ? "bg-info-tint text-info-ink"
      : "bg-positive-tint text-positive-ink";
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(session.title || "");
  const [saving, setSaving] = useState(false);
  const [optimisticTitle, setOptimisticTitle] = useState(session.title || "");

  const save = async () => {
    const t = (title || "").trim();
    if (!t || saving) return;

    const previousTitle = optimisticTitle;
    setOptimisticTitle(t);
    setSaving(true);

    try {
      const result = await updateSessionTitle({
        sessionId: session.id,
        title: t,
      });
      setIsEditing(false);
      switch (result) {
        case "renamed":
          onRenamed({ ...session, title: t });
          toast({ title: "Title updated" });
          break;
        case "notFound":
          setOptimisticTitle(previousTitle);
          setTitle(previousTitle);
          toast({ title: "Session not found" });
          break;
        default: {
          const _exhaustive: never = result;
          return _exhaustive;
        }
      }
    } catch {
      setOptimisticTitle(previousTitle);
      toast({ title: "Error", variant: "destructive" });
    }
    setSaving(false);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setTitle(optimisticTitle);
  };

  const [seenTitle, setSeenTitle] = useState(session.title);
  if (seenTitle !== session.title) {
    setSeenTitle(session.title);
    setOptimisticTitle(session.title || "");
    setTitle(session.title || "");
  }

  return (
    <Link
      href={`/activity/details?sessionId=${session.id}`}
      className="relative block bg-surface p-6 shadow-xs border border-line hover:bg-canvas transition-colors cursor-pointer group"
    >
      <div className="flex justify-between items-start mb-3">
        <div className="min-w-0 flex-1">
          <div className="flex justify-between items-start">
            <div className="flex-1 min-w-0">
              {isEditing ? (
                <Input
                  ref={focusInput}
                  className="w-full bg-transparent border border-transparent p-0 h-auto text-lg font-medium text-ink hover:underline truncate block focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:outline-hidden md:text-lg"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter title..."
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void save();
                    if (e.key === "Escape") cancelEdit();
                  }}
                  onClick={(e) => e.preventDefault()}
                />
              ) : (
                <div className="text-lg font-medium text-ink hover:underline truncate block">
                  {optimisticTitle ||
                    `${typeLabel} - ${new Date((session.started_at ?? 0) * 1000).toLocaleDateString()}`}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 ml-4 shrink-0">
              {isEditing ? (
                <>
                  <Button
                    onClick={withoutNavigation(() => void save())}
                    size="sm"
                    disabled={saving || !title.trim()}
                  >
                    {saving ? "Saving..." : "Save"}
                  </Button>
                  <Button
                    onClick={withoutNavigation(cancelEdit)}
                    variant="outline"
                    size="sm"
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    onClick={withoutNavigation(() => setIsEditing(true))}
                    variant="outline"
                    size="sm"
                    disabled={saving}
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
            {new Date((session.started_at ?? 0) * 1000).toLocaleString()}
          </div>
        </div>
      </div>
      <span
        className={`capitalize inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${typeColor}`}
      >
        <TypeIcon className="h-3 w-3" />
        {typeLabel}
      </span>
    </Link>
  );
}
