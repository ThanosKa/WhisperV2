import { ArrowDown } from "lucide-react";
import { Button } from "@whisper/ui/components/button";

export const FAR_FROM_END = { yEnd: 96 };

export function ToLatestButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="pointer-events-none invisible relative z-10 flex h-0 scale-95 justify-center opacity-0 transition-[opacity,scale,visibility] duration-fast ease-power3-out peer-data-overflow-y-end:visible peer-data-overflow-y-end:scale-100 peer-data-overflow-y-end:opacity-100 peer-has-data-gliding:invisible! peer-has-data-gliding:opacity-0! motion-reduce:scale-100">
      <div className="pointer-events-auto absolute bottom-3 rounded-full bg-popover shadow-popover">
        <Button
          variant="secondary"
          size="icon"
          aria-label="Go to the latest message"
          className="rounded-full"
          onClick={onClick}
        >
          <ArrowDown aria-hidden />
        </Button>
      </div>
    </div>
  );
}
