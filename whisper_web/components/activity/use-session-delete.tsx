"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { deleteSession } from "@/lib/api/conversations";
import { type Session } from "@/lib/api/types";
import { useToast } from "@/hooks/use-toast";

type SessionId = Session["id"];

export type SessionDelete =
  | { kind: "idle" }
  | { kind: "confirming"; id: SessionId }
  | { kind: "deleting"; id: SessionId };

const DONE_TOAST = {
  deleted: "Activity deleted",
  notFound: "Session not found",
} satisfies Record<Awaited<ReturnType<typeof deleteSession>>, string>;

type SessionDeleteArgs = {
  onDeleted: (id: SessionId) => void;
};

export function useSessionDelete({ onDeleted }: SessionDeleteArgs) {
  const { toast } = useToast();
  const [state, setState] = useState<SessionDelete>({ kind: "idle" });

  const confirm = async () => {
    if (state.kind !== "confirming") return;
    const { id } = state;
    setState({ kind: "deleting", id });
    const result = await deleteSession(id).catch(() => null);
    setState({ kind: "idle" });
    if (result === null) {
      toast({ title: "Error", variant: "destructive" });
      return;
    }
    toast({ title: DONE_TOAST[result] });
    onDeleted(id);
  };

  const dismiss = () =>
    setState((current) =>
      current.kind === "confirming" ? { kind: "idle" } : current,
    );

  const dialog = (
    <ConfirmDialog
      open={state.kind !== "idle"}
      onOpenChange={(open) => {
        if (!open) dismiss();
      }}
      title="Delete"
      description="Are you sure you want to delete this activity? This cannot be undone."
      confirmLabel="Delete"
      variant="destructive"
      loading={state.kind === "deleting"}
      onConfirm={() => void confirm()}
    />
  );

  return {
    deletingId: state.kind === "deleting" ? state.id : null,
    ask: (id: SessionId) => setState({ kind: "confirming", id }),
    dialog,
  };
}
