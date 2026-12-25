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
      <Copy className={cn(ICON, copied && "opacity-0 motion-safe:scale-50")} />
      <Check
        className={cn(
          ICON,
          copied
            ? "opacity-100 motion-safe:scale-100"
            : "opacity-0 motion-safe:scale-50",
        )}
      />
    </span>
  );
}
