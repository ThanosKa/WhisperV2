import type { RefObject } from "react";
import { Button } from "@whisper/ui/components/button";
import { ScrollArea } from "@whisper/ui/components/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@whisper/ui/components/tooltip";
import { cn } from "@whisper/ui/lib/cn";
import { useCopied } from "@/renderer/shared/use-copied";
import { CopyGlyph } from "@/renderer/shared/copy-glyph";
import { speakerSide, type SttMessage } from "./transcript-state";

const ENTER = "motion-safe:animate-reveal-fade";

const BUBBLE =
  "group relative box-border max-w-[80%] cursor-text rounded-xl py-2 ps-3 pe-9 text-small wrap-break-word select-text";

const BUBBLE_SIDE = {
  me: "ms-auto self-end rounded-br-sm bg-primary text-primary-foreground",
  them: "me-auto self-start rounded-bl-sm bg-secondary text-secondary-foreground",
} as const;

function MessageBubble({ message }: { message: SttMessage }) {
  const { copied, markCopied, resetTimer } = useCopied();
  const side = speakerSide({ speaker: message.speaker });

  const copy = () => {
    void navigator.clipboard
      .writeText(message.text)
      .then(markCopied, () => undefined);
  };

  return (
    <div data-speaker={side} className={cn(BUBBLE, BUBBLE_SIDE[side], ENTER)}>
      {resetTimer}
      {message.text}
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label="Copy message"
              className="absolute top-1.5 right-1.5 opacity-0 transition-[background-color,scale,opacity] group-hover:opacity-100 focus-visible:opacity-100"
              onClick={copy}
            />
          }
        >
          <CopyGlyph copied={copied} className="size-3" />
        </TooltipTrigger>
        <TooltipContent>Copy message</TooltipContent>
      </Tooltip>
    </div>
  );
}

export function TranscriptView({
  messages,
  containerRef,
}: {
  messages: SttMessage[];
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <ScrollArea
      viewportRef={containerRef}
      viewportClassName="min-h-50 max-h-103"
    >
      {messages.length === 0 ? (
        <p className="m-0 flex h-25 items-center justify-center text-caption text-muted-foreground">
          Waiting for speech
        </p>
      ) : (
        <TooltipProvider>
          <div className="flex flex-col gap-2 px-3 pt-3 pb-4">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
          </div>
        </TooltipProvider>
      )}
    </ScrollArea>
  );
}
