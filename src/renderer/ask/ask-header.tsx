import { Plus, Sparkles, X } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import { cn } from "@whisper/ui/lib/cn";
import { CopyGlyph } from "@/renderer/shared/copy-glyph";

type AskHeaderProps = {
  besideChats: boolean;
  hasChat: boolean;
  copied: boolean;
  onCopy: () => void;
  onNewChat: () => void;
  onClose: () => void;
};

export function AskHeader({
  besideChats,
  hasChat,
  copied,
  onCopy,
  onNewChat,
  onClose,
}: AskHeaderProps) {
  return (
    <div
      className={cn(
        "box-border flex h-12 shrink-0 items-center gap-2 pe-2.5",
        besideChats ? "ps-4" : "ps-11",
      )}
    >
      <h1 className="m-0 flex shrink-0 items-center gap-1.5 text-small font-medium whitespace-nowrap">
        <Sparkles aria-hidden className="size-4 text-accent-text" />
        Ask
      </h1>
      <span className="min-w-0 flex-1" />
      <div className="flex shrink-0 items-center gap-0.5">
        {hasChat && !besideChats && <NewChatButton onClick={onNewChat} />}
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

export function NewChatButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" className="font-sans" onClick={onClick}>
      <Plus data-icon="inline-start" />
      New chat
    </Button>
  );
}
