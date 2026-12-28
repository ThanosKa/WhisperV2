import { useRef, useState, type RefObject } from "react";
import { Button } from "@whisper/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@whisper/ui/components/dialog";
import type { AskChatSummary } from "@/shared/ask-thread";

export function DeleteChatDialog({
  chat,
  open,
  container,
  focusAfter,
  onDelete,
  onClose,
}: {
  chat: AskChatSummary;
  open: boolean;
  container: RefObject<HTMLElement | null>;
  focusAfter: () => HTMLElement | null;
  onDelete: () => Promise<string | null>;
  onClose: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const confirm = () => {
    setProblem(null);
    void onDelete().then(setProblem);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        role="alertdialog"
        aria-modal="true"
        container={container}
        showCloseButton={false}
        initialFocus={cancel}
        finalFocus={() => focusAfter() ?? false}
        className="max-w-sm font-sans"
      >
        <DialogHeader>
          <DialogTitle className="m-0">Delete this chat?</DialogTitle>
          <DialogDescription className="m-0 wrap-anywhere">
            “<bdi>{chat.title}</bdi>” and its screenshots will be deleted for
            good. Recordings stay.
          </DialogDescription>
          {problem !== null && (
            <p role="alert" className="m-0 text-small text-destructive">
              {problem}
            </p>
          )}
        </DialogHeader>
        <DialogFooter>
          <DialogClose
            render={
              <Button ref={cancel} variant="secondary" className="font-sans" />
            }
          >
            Cancel
          </DialogClose>
          <Button variant="destructive" className="font-sans" onClick={confirm}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
