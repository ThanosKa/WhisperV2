import { Sparkles, X } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import { cn } from "@whisper/ui/lib/cn";
import { CopyGlyph } from "@/renderer/shared/copy-glyph";
import { chatsMotion } from "./chats-motion";

type AskHeaderProps = {
  besideChats: boolean;
  hasChat: boolean;
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
};

export function AskHeader({
  besideChats,
  hasChat,
  copied,
  onCopy,
  onClose,
}: AskHeaderProps) {
  return (
    <div className="box-border flex h-12 shrink-0 items-center gap-2 ps-4 pe-2.5">
      <h1
        className={cn(
          "m-0 flex shrink-0 items-center gap-1.5 text-small font-medium whitespace-nowrap transition-[translate]",
          chatsMotion({ isOpen: besideChats }),
          !besideChats && "translate-x-13.5",
        )}
      >
        <Sparkles aria-hidden className="size-4 text-accent-text" />
        Ask
      </h1>
      <span className="min-w-0 flex-1" />
      <div className="flex shrink-0 items-center gap-0.5">
        {hasChat && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Copy the conversation"
            onClick={onCopy}
          >
            <CopyGlyph copied={copied} className="size-3.5" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close"
          onClick={onClose}
        >
          <X aria-hidden className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
