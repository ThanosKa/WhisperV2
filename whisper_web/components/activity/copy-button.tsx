"use client";

import { useRef, useState } from "react";
import { Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useToast } from "@/hooks/use-toast";

const COPIED_MS = 2000;

type CopyButtonProps = {
  text: string;
  look: "card" | "bubble";
};

export function CopyButton({ text, look }: CopyButtonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
      toast({ title: "Copied to clipboard" });
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const icon = copied ? (
    <Check className="h-4 w-4" />
  ) : (
    <Copy className="h-4 w-4" />
  );

  switch (look) {
    case "card":
      return (
        <Button
          onClick={() => void copy()}
          variant="ghost"
          size="sm"
          className="h-6 w-6 p-0 text-session-ink-faint hover:text-session-ink-muted"
        >
          {icon}
        </Button>
      );
    case "bubble":
      return (
        <button
          onClick={() => void copy()}
          className={cn(
            "opacity-0 transition-all duration-200 p-1.5 rounded-lg shrink-0",
            "group-hover/msg:opacity-100",
            copied
              ? "bg-positive-tint text-positive"
              : "hover:bg-well text-ink-faint hover:text-ink-muted",
          )}
          title="Copy message"
        >
          {icon}
        </button>
      );
    default: {
      const _exhaustive: never = look;
      return _exhaustive;
    }
  }
}
