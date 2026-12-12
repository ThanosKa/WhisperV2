"use client";

import { Calendar, Timer } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import { Input } from "@whisper/ui/components/input";
import { type Session } from "@/lib/api/types";
import { sessionDisplay } from "@/components/activity/session-display";
import { useSessionRename } from "@/components/activity/use-session-rename";

type SessionHeaderProps = {
  session: Session;
  deleting: boolean;
  onDelete: () => void;
  onRenamed: (session: Session) => void;
  onNotFound: () => void;
};

const focusAtEnd = (input: HTMLInputElement | null) => {
  if (input === null) return;
  input.focus();
  const length = input.value.length;
  input.setSelectionRange(length, length);
};

export function SessionHeader({
  session,
  deleting,
  onDelete,
  onRenamed,
  onNotFound,
}: SessionHeaderProps) {
  const rename = useSessionRename({ session, onRenamed, onNotFound });
  const { edit } = rename;
  const display = sessionDisplay(session);
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
      <div className="flex-1 space-y-4">
        <div>
          {edit.kind !== "viewing" ? (
            <Input
              ref={focusAtEnd}
              className="w-full border border-transparent bg-transparent p-0 text-3xl! font-semibold text-session-ink focus-visible:outline-hidden focus-visible:ring-0"
              value={edit.draft}
              onChange={(event) => rename.change(event.target.value)}
              placeholder="Enter title..."
              onKeyDown={(event) => {
                if (event.key === "Enter") void rename.save();
                if (event.key === "Escape") rename.cancel();
              }}
              disabled={edit.kind === "saving"}
            />
          ) : (
            <h1 className="text-3xl font-semibold leading-tight text-session-ink">
              {display.title}
            </h1>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm text-session-ink-muted">
          {display.started && (
            <>
              <span className="rounded-sm border border-session-line bg-session-chip px-3 py-1 flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5" />
                {display.started.longDay}
              </span>
              <span className="rounded-sm border border-session-line bg-session-chip px-3 py-1 flex items-center gap-2">
                <Timer className="h-3.5 w-3.5" />
                {display.started.clock}
              </span>
            </>
          )}
          <span
            className={`rounded-sm border border-session-line bg-session-chip px-3 py-1 flex items-center gap-2 ${display.ink}`}
          >
            {display.label}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {edit.kind !== "viewing" ? (
          <>
            <Button
              onClick={() => void rename.save()}
              size="sm"
              disabled={edit.kind === "saving" || !edit.draft.trim()}
            >
              {edit.kind === "saving" ? "Saving…" : "Save"}
            </Button>
            <Button
              onClick={rename.cancel}
              variant="outline"
              size="sm"
              disabled={edit.kind === "saving"}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button onClick={rename.start} variant="outline" size="sm">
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
