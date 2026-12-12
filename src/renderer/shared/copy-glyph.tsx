import { Check, Copy } from "lucide-react";
import { cn } from "@whisper/ui/lib/cn";

const ICON = "absolute size-full transition-[opacity,scale] duration-base";

export function CopyGlyph({
  copied,
  className,
}: {
  copied: boolean;
  className: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("relative grid place-items-center", className)}
    >
      <Copy className={cn(ICON, copied && "scale-50 opacity-0")} />
      <Check
        className={cn(
          ICON,
          copied ? "scale-100 opacity-100" : "scale-50 opacity-0",
        )}
      />
    </span>
  );
}
