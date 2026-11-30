"use client";

import { Calendar, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type Session } from "@/lib/api/types";

type SessionHeaderProps = {
  session: Session;
  editingTitle: boolean;
  savingTitle: boolean;
  deleting: boolean;
  newTitle: string;
  onTitleChange: (title: string) => void;
  onStartEdit: () => void;
  onSaveTitle: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
};

const focusAtEnd = (input: HTMLInputElement | null) => {
  if (input === null) return;
  input.focus();
  const length = input.value.length;
  input.setSelectionRange(length, length);
};

export function SessionHeader({
  session,
  editingTitle,
  savingTitle,
  deleting,
  newTitle,
  onTitleChange,
  onStartEdit,
  onSaveTitle,
  onCancelEdit,
  onDelete,
}: SessionHeaderProps) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
      <div className="flex-1 space-y-4">
        <div>
          {editingTitle ? (
            <Input
              ref={focusAtEnd}
              className="w-full border border-transparent bg-transparent p-0 text-3xl! font-semibold text-session-ink focus-visible:outline-hidden focus-visible:ring-0"
              value={newTitle}
              onChange={(event) => onTitleChange(event.target.value)}
              placeholder="Untitled session"
              onKeyDown={(event) => {
                if (event.key === "Enter") onSaveTitle();
                if (event.key === "Escape") onCancelEdit();
              }}
              disabled={savingTitle}
            />
          ) : (
            <h1 className="text-3xl font-semibold leading-tight text-session-ink">
              {session.title ||
                new Date((session.started_at ?? 0) * 1000).toLocaleDateString()}
            </h1>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm text-session-ink-muted">
          <span className="rounded-sm border border-session-line bg-session-chip px-3 py-1 flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5" />
            {new Date((session.started_at ?? 0) * 1000).toLocaleDateString(
              "en-US",
              {
                month: "long",
                day: "numeric",
                year: "numeric",
              },
            )}
          </span>
          <span className="rounded-sm border border-session-line bg-session-chip px-3 py-1 flex items-center gap-2">
            <Timer className="h-3.5 w-3.5" />
            {new Date((session.started_at ?? 0) * 1000).toLocaleTimeString(
              "en-US",
              {
                hour: "numeric",
                minute: "2-digit",
                hour12: true,
              },
            )}
          </span>
          <span
            className={`rounded-sm border border-session-line bg-session-chip px-3 py-1 flex items-center gap-2 ${
              session.session_type === "listen"
                ? "bg-info-tint text-info-ink"
                : "bg-positive-tint text-positive-ink"
            }`}
          >
            {session.session_type === "listen" ? "Meeting" : "Question"}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {editingTitle ? (
          <>
            <Button
              onClick={onSaveTitle}
              size="sm"
              disabled={savingTitle || !newTitle.trim()}
            >
              {savingTitle ? "Saving…" : "Save"}
            </Button>
            <Button
              onClick={onCancelEdit}
              variant="outline"
              size="sm"
              disabled={savingTitle}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onStartEdit} variant="outline" size="sm">
              Edit
            </Button>
            <Button
              onClick={onDelete}
              variant="destructive"
              size="sm"
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
