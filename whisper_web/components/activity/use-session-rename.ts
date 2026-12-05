import { useState } from "react";
import { updateSessionTitle } from "@/lib/api/conversations";
import { type Session } from "@/lib/api/types";
import { useToast } from "@/hooks/use-toast";

export type TitleEdit =
  | { kind: "viewing" }
  | { kind: "editing"; draft: string }
  | { kind: "saving"; draft: string };

type SessionRenameArgs = {
  session: Session;
  onRenamed: (session: Session) => void;
  onNotFound: () => void;
};

export function useSessionRename({
  session,
  onRenamed,
  onNotFound,
}: SessionRenameArgs) {
  const { toast } = useToast();
  const [edit, setEdit] = useState<TitleEdit>({ kind: "viewing" });

  const start = () => setEdit({ kind: "editing", draft: session.title ?? "" });

  const change = (draft: string) =>
    setEdit((current) =>
      current.kind === "viewing" ? current : { ...current, draft },
    );

  const cancel = () => setEdit({ kind: "viewing" });

  const save = async () => {
    if (edit.kind !== "editing") return;
    const title = edit.draft.trim();
    if (!title) return;

    setEdit({ kind: "saving", draft: edit.draft });
    try {
      const result = await updateSessionTitle({ sessionId: session.id, title });
      setEdit({ kind: "viewing" });
      switch (result) {
        case "renamed":
          onRenamed({ ...session, title });
          toast({ title: "Title updated" });
          break;
        case "notFound":
          onNotFound();
          break;
        default: {
          const _exhaustive: never = result;
          return _exhaustive;
        }
      }
    } catch {
      setEdit((current) =>
        current.kind === "saving"
          ? { kind: "editing", draft: current.draft }
          : current,
      );
      toast({ title: "Error", variant: "destructive" });
    }
  };

  return { edit, start, change, cancel, save };
}
