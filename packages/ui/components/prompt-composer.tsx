import { ArrowUp, Loader2, Square } from "lucide-react";
import * as React from "react";
import { Button } from "@whisper/ui/components/button";
import { Kbd, KbdGroup } from "@whisper/ui/components/kbd";
import { Textarea } from "@whisper/ui/components/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@whisper/ui/components/tooltip";
import { cn } from "@whisper/ui/lib/cn";

type PromptComposerStatus = "idle" | "submitting" | "streaming";

type PromptComposerProps = {
  onSubmit: (message: { text: string }) => void;
  onStop?: (() => void) | undefined;
  status?: PromptComposerStatus | undefined;
  placeholder?: string | undefined;
  label?: string | undefined;
  allowEmpty?: boolean | undefined;
  inputRef?: React.Ref<HTMLTextAreaElement> | undefined;
  tools?: React.ReactNode;
  disabled?: boolean | undefined;
  className?: string | undefined;
};

const swapIcon = cn(
  "absolute transition-[opacity,scale,filter] duration-slow",
  "data-hidden:opacity-0 data-hidden:duration-fast motion-safe:data-hidden:scale-25 motion-safe:data-hidden:blur-xs",
);

function PromptComposer({
  onSubmit,
  onStop,
  status = "idle",
  placeholder = "Write a message…",
  label = "Message",
  allowEmpty = false,
  inputRef,
  tools,
  disabled,
  className,
}: PromptComposerProps) {
  const [text, setText] = React.useState("");
  const composing = React.useRef(false);

  const streaming = status === "streaming";
  const submitting = status === "submitting";
  const canSend =
    !disabled && !submitting && (allowEmpty || text.trim().length > 0);
  const showsStop = streaming && text.trim().length === 0 && onStop;

  const submit = () => {
    if (!canSend) return;
    onSubmit({ text: text.trim() });
    setText("");
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if (!(event.target instanceof HTMLTextAreaElement)) return;
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      composing.current
    )
      return;
    event.preventDefault();
    submit();
  };

  const sendLabel = showsStop ? "Stop" : submitting ? "Sending" : "Send";

  return (
    <TooltipProvider>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- catches Enter from the textarea inside */}
      <form
        data-slot="prompt-composer"
        data-disabled={disabled ? "" : undefined}
        aria-busy={submitting || streaming || undefined}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          "m-0 box-border flex w-full min-w-0 flex-col gap-1.5 rounded-2xl border border-transparent bg-secondary p-1.5 shadow-field transition-[box-shadow]",
          "has-[textarea:focus-visible]:outline-1 has-[textarea:focus-visible]:outline-offset-0 has-[textarea:focus-visible]:outline-transparent has-[textarea:focus-visible]:ring-offset-1 has-[textarea:focus-visible]:ring-offset-ring has-[textarea:focus-visible]:ring-3 has-[textarea:focus-visible]:ring-ring/20",
          "data-disabled:opacity-50 data-disabled:**:data-disabled:opacity-100",
          className,
        )}
      >
        <Textarea
          ref={inputRef}
          aria-label={label}
          placeholder={placeholder}
          value={text}
          disabled={disabled}
          onValueChange={(next) => setText(next)}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          className="box-border max-h-60 min-h-[3lh] resize-none bg-transparent font-sans shadow-none disabled:opacity-100 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:outline-0"
        />
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">{tools}</div>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant={showsStop ? "secondary" : "primary"}
                  size="icon"
                  type={showsStop ? "button" : "submit"}
                  focusableWhenDisabled
                  disabled={showsStop ? false : !canSend}
                  aria-label={sendLabel}
                  onClick={showsStop ? onStop : undefined}
                  className="relative shrink-0"
                />
              }
            >
              <ArrowUp
                aria-hidden
                data-hidden={showsStop || submitting ? "" : undefined}
                className={swapIcon}
              />
              <Loader2
                aria-hidden
                data-hidden={submitting ? undefined : ""}
                className={cn(
                  swapIcon,
                  "motion-safe:animate-spin motion-reduce:animate-pulse",
                )}
              />
              <Square
                aria-hidden
                data-hidden={showsStop ? undefined : ""}
                className={cn(swapIcon, "fill-current")}
              />
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              {sendLabel}
              {submitting ? null : (
                <KbdGroup>
                  <Kbd>{showsStop ? "Esc" : "Enter"}</Kbd>
                </KbdGroup>
              )}
            </TooltipContent>
          </Tooltip>
        </div>
      </form>
    </TooltipProvider>
  );
}

export { PromptComposer, type PromptComposerProps, type PromptComposerStatus };
