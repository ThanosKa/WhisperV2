import { Image } from "lucide-react";
import type { MouseEvent } from "react";
import type { ScreenshotData } from "@/shared/ipc-types";
import { screenshotLabel } from "./ask-text";

const PREVIEW_OFFSET_X = -100;
const PREVIEW_GAP_Y = 4;

export function ScreenshotIndicator({
  screenshot,
}: {
  screenshot: ScreenshotData;
}) {
  const showPreview = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const position = {
      x: Math.round(rect.left + window.screenX + PREVIEW_OFFSET_X),
      y: Math.round(rect.bottom + window.screenY + PREVIEW_GAP_Y),
    };
    window.api.screenshot.show({ base64Data: screenshot.base64, position });
  };

  return (
    <div
      className="screenshot-indicator flex cursor-pointer items-center gap-1 py-0.5 text-caption text-muted-foreground transition-[color] duration-fast hover:text-foreground"
      onMouseEnter={showPreview}
      onMouseLeave={() => window.api.screenshot.hide()}
    >
      <Image aria-hidden className="size-3" />
      {screenshotLabel({ timestamp: screenshot.timestamp })}
    </div>
  );
}
