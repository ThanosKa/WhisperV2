"use client";

import { useRef, useState } from "react";
import { Copy, Check } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { TipButton } from "@/components/activity/tip-button";

const COPIED_MS = 2000;

const LOOKS = {
  card: { label: "Copy", className: undefined },
  bubble: {
    label: "Copy message",
    className:
      "opacity-0 transition-[background-color,scale,opacity] group-hover/msg:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100",
  },
} satisfies Record<string, { label: string; className: string | undefined }>;

type CopyButtonProps = {
  text: string;
  look: keyof typeof LOOKS;
};

export function CopyButton({ text, look }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { label, className } = LOOKS[look];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
      toast({ title: "Copied to clipboard" });
    } catch {
      toast({ title: "Could not copy to clipboard", variant: "error" });
    }
  };

  return (
    <TipButton
      label={label}
      tip={copied ? "Copied" : label}
      onClick={() => void copy()}
      className={className}
    >
      {copied ? <Check /> : <Copy />}
    </TipButton>
  );
}
