import { PanelLeft, Plus } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import { cn } from "@whisper/ui/lib/cn";
import { SIDEBAR_ID } from "./ask-sidebar";
import { chatsMotion } from "./chats-motion";

type ChatsControlsProps = {
  isOpen: boolean;
  onToggle: () => void;
  onNewChat: () => void;
};

export function ChatsControls({
  isOpen,
  onToggle,
  onNewChat,
}: ChatsControlsProps) {
  return (
    <div className="absolute start-3 top-3 z-20 flex gap-0.5">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Past chats"
        aria-expanded={isOpen}
        aria-controls={isOpen ? SIDEBAR_ID : undefined}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onToggle}
      >
        <PanelLeft aria-hidden className="size-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        title={isOpen ? undefined : "New chat"}
        className="gap-0 px-1 font-sans"
        onClick={onNewChat}
      >
        <Plus aria-hidden className="size-3.5" />
        <span
          className={cn(
            "overflow-clip transition-[width] [interpolate-size:allow-keywords]",
            chatsMotion({ isOpen }),
            isOpen ? "w-fit" : "w-0",
          )}
        >
          <span className="block w-max px-1">New chat</span>
        </span>
      </Button>
    </div>
  );
}
