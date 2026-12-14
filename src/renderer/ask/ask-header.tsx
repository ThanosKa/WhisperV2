import { Brain, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import { Shimmer } from "@whisper/ui/components/shimmer";
import { CopyGlyph } from "@/renderer/shared/copy-glyph";
import type { AskHeader as AskHeaderState } from "./ask-state";

export function AskHeader({
  visible,
  header,
  copied,
  onCopy,
  onNewChat,
  onClose,
}: {
  visible: boolean;
  header: AskHeaderState;
  copied: boolean;
  onCopy: () => void;
  onNewChat: () => void;
  onClose: () => void;
}) {
  const Icon = header.icon === "brain" ? Brain : Sparkles;
  return (
    <div
      className={`box-border h-12 shrink-0 items-center gap-2 ps-4 pe-2.5 ${visible ? "flex" : "hidden"}`}
    >
      <span className="flex shrink-0 items-center gap-1.5 text-small font-medium whitespace-nowrap">
        <Icon aria-hidden className="size-4 text-accent-text" />
        {header.pulsing ? (
          <Shimmer>{header.dots ? `${header.label}…` : header.label}</Shimmer>
        ) : (
          header.label
        )}
      </span>
      <span className="min-w-0 flex-1" />
      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          variant="ghost"
          size="sm"
          className="font-sans"
          onClick={onNewChat}
        >
          <Plus data-icon="inline-start" />
          New chat
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Copy the conversation"
          onClick={onCopy}
        >
          <CopyGlyph copied={copied} className="size-3.5" />
        </Button>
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
