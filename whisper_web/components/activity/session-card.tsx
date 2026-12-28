"use client";

import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { Badge } from "@whisper/ui/components/badge";
import { Button } from "@whisper/ui/components/button";
import { Input } from "@whisper/ui/components/input";
import { type Session } from "@/lib/api/types";
import { SESSION_TITLE_MAX_LENGTH } from "@desktop/shared/session-title";
import { sessionDisplay } from "@/components/activity/session-display";
import { TipButton } from "@/components/activity/tip-button";
import { toast } from "@/hooks/use-toast";
import {
  useSessionRename,
  type TitleEdit,
} from "@/components/activity/use-session-rename";

type SessionCardProps = {
  session: Session;
  onDelete: (id: Session["id"]) => void;
  deletingId: Session["id"] | null;
  onRenamed: (session: Session) => void;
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
  const display = sessionDisplay(session);
  const rename = useSessionRename({
    session,
    onRenamed,
    onNotFound: () => toast({ title: "Session not found" }),
  });
  const { edit } = rename;
  const deleting = deletingId === session.id;

  return (
    <li
      data-slot="session-row"
      className="relative flex min-h-14 items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-accent has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-ring"
    >
      <div className="min-w-0 flex-1">
        {edit.kind === "viewing" ? (
          <Link
            href={`/activity/details?sessionId=${session.id}`}
            title={display.title}
            className="line-clamp-2 text-body font-medium wrap-break-word text-foreground outline-none after:absolute after:inset-0 after:rounded-xl"
          >
            <bdi>{display.title}</bdi>
          </Link>
        ) : (
          <Input
            ref={focusInput}
            value={edit.draft}
            onChange={(e) => rename.change(e.target.value)}
            placeholder="Enter title..."
            aria-label="Title"
            maxLength={SESSION_TITLE_MAX_LENGTH}
            disabled={edit.kind === "saving"}
            onKeyDown={(e) => {
              if (e.key === "Enter") void rename.save();
              if (e.key === "Escape") rename.cancel();
            }}
          />
        )}
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted-foreground">
          <Badge variant={display.badge}>
            <display.Icon aria-hidden />
            {display.label}
          </Badge>
          {display.started && (
            <span className="whitespace-nowrap tabular-nums">
              {display.started.dateTime}
            </span>
          )}
        </div>
      </div>
      <div className="relative flex shrink-0 items-center gap-1">
        <RowActions
          edit={edit}
          deleting={deleting}
          onSave={() => void rename.save()}
          onCancel={rename.cancel}
          onEdit={rename.start}
          onDelete={() => onDelete(session.id)}
        />
      </div>
    </li>
  );
}

type RowActionsProps = {
  edit: TitleEdit;
  deleting: boolean;
  onSave: () => void;
  onCancel: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

function RowActions({
  edit,
  deleting,
  onSave,
  onCancel,
  onEdit,
  onDelete,
}: RowActionsProps) {
  if (deleting)
    return (
      <span className="text-small text-muted-foreground">Deleting...</span>
    );
  switch (edit.kind) {
    case "viewing":
      return (
        <>
          <TipButton label="Edit" tip="Rename" onClick={onEdit}>
            <Pencil />
          </TipButton>
          <TipButton label="Delete" onClick={onDelete}>
            <Trash2 />
          </TipButton>
        </>
      );
    case "editing":
    case "saving":
      return (
        <>
          <Button
            size="sm"
            onClick={onSave}
            disabled={edit.kind === "saving" || !edit.draft.trim()}
          >
            {edit.kind === "saving" ? "Saving..." : "Save"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={onCancel}
            disabled={edit.kind === "saving"}
          >
            Cancel
          </Button>
        </>
      );
    default: {
      const _exhaustive: never = edit;
      return _exhaustive;
    }
  }
}
