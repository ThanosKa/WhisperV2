"use client";

import { Calendar, Clock, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@whisper/ui/components/badge";
import { Button } from "@whisper/ui/components/button";
import { Input } from "@whisper/ui/components/input";
import { type Session, type Transcript } from "@/lib/api/types";
import { SESSION_TITLE_MAX_LENGTH } from "@desktop/shared/session-title";
import { sessionDisplay } from "@/components/activity/session-display";
import { TranscriptDownload } from "@/components/activity/transcript-download";
import { useSessionRename } from "@/components/activity/use-session-rename";

type SessionHeaderProps = {
  session: Session;
  transcripts: Transcript[];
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
  transcripts,
  deleting,
  onDelete,
  onRenamed,
  onNotFound,
}: SessionHeaderProps) {
  const rename = useSessionRename({ session, onRenamed, onNotFound });
  const { edit } = rename;
  const display = sessionDisplay(session);
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:basis-64">
        {edit.kind === "viewing" ? (
          <h1 className="text-heading font-semibold text-pretty wrap-break-word text-foreground">
            <bdi>{display.title}</bdi>
          </h1>
        ) : (
          <Input
            ref={focusAtEnd}
            value={edit.draft}
            onChange={(event) => rename.change(event.target.value)}
            placeholder="Enter title..."
            aria-label="Title"
            maxLength={SESSION_TITLE_MAX_LENGTH}
            onKeyDown={(event) => {
              if (event.key === "Enter") void rename.save();
              if (event.key === "Escape") rename.cancel();
            }}
            disabled={edit.kind === "saving"}
          />
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-muted-foreground">
          <Badge variant={display.badge}>
            <display.Icon aria-hidden />
            {display.label}
          </Badge>
          {display.started && (
            <>
              <span className="flex items-center gap-1.5">
                <Calendar aria-hidden className="size-3.5" />
                {display.started.longDay}
              </span>
              <span className="flex items-center gap-1.5 tabular-nums">
                <Clock aria-hidden className="size-3.5" />
                {display.started.clock}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {edit.kind === "viewing" ? (
          <>
            {transcripts.length > 0 && (
              <TranscriptDownload session={session} transcripts={transcripts} />
            )}
            <Button variant="secondary" onClick={rename.start}>
              <Pencil aria-hidden data-icon="inline-start" />
              Edit
            </Button>
            <Button
              variant="destructive"
              onClick={onDelete}
              disabled={deleting}
            >
              <Trash2 aria-hidden data-icon="inline-start" />
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </>
        ) : (
          <>
            <Button
              onClick={() => void rename.save()}
              disabled={edit.kind === "saving" || !edit.draft.trim()}
            >
              {edit.kind === "saving" ? "Saving…" : "Save"}
            </Button>
            <Button
              onClick={rename.cancel}
              variant="secondary"
              disabled={edit.kind === "saving"}
            >
              Cancel
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
