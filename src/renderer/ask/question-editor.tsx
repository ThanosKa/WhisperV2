import { useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@whisper/ui/components/button";
import { Textarea } from "@whisper/ui/components/textarea";
import { RunOnMount } from "@/renderer/shared/run-on-mount";

export function QuestionEditor({
  text: sent,
  dropsLater,
  onSend,
  onCancel,
}: {
  text: string;
  dropsLater: boolean;
  onSend: ({ text }: { text: string }) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(sent);
  const field = useRef<HTMLTextAreaElement>(null);
  const canSend = text.trim().length > 0;

  const send = () => {
    if (canSend) onSend({ text: text.trim() });
  };

  const focusAtEnd = () => {
    field.current?.focus();
    field.current?.setSelectionRange(sent.length, sent.length);
  };

  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onCancel();
  };

  const onFieldKeyDown = (event: KeyboardEvent) => {
    cancelOnEscape(event);
    const sends =
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing;
    if (!sends) return;
    event.preventDefault();
    send();
  };

  return (
    <form
      data-question-editor
      className="flex flex-col gap-2 motion-safe:animate-reveal-fade"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <RunOnMount run={focusAtEnd} />
      <Textarea
        ref={field}
        aria-label="Edit message"
        value={text}
        onValueChange={setText}
        onKeyDown={onFieldKeyDown}
        className="max-h-48 min-h-10 resize-none overscroll-contain"
      />
      <div className="flex items-center justify-end gap-2">
        {dropsLater && (
          <p className="m-0 min-w-0 flex-1 text-caption text-muted-foreground">
            Sending this removes the messages below it.
          </p>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={onCancel}
          onKeyDown={cancelOnEscape}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          onKeyDown={cancelOnEscape}
          size="sm"
          className="shrink-0"
          disabled={!canSend}
        >
          Send
        </Button>
      </div>
    </form>
  );
}
