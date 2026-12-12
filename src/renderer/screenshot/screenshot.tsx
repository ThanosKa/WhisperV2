import { useState } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";

const CONTAINER =
  "relative flex h-full w-full cursor-default items-center justify-center overflow-hidden rounded-2xl p-3 font-sans text-foreground select-none";

export function Screenshot() {
  const [screenshotData, setScreenshotData] = useState<string | null>(null);
  useIpcEvent({
    channel: "screenshot:data",
    listener: (data) => setScreenshotData(data),
  });

  return (
    <div
      data-glass="shell"
      className={CONTAINER}
      onMouseEnter={() => window.api.screenshot.cancelHide()}
      onMouseLeave={() => window.api.screenshot.hide()}
    >
      {screenshotData === null || screenshotData === "" ? (
        <div className="flex items-center justify-center p-5 text-caption text-muted-foreground">
          Loading screenshot...
        </div>
      ) : (
        <picture className="contents">
          <img
            src={`data:image/jpeg;base64,${screenshotData}`}
            alt="Screenshot"
            className="max-h-full max-w-full rounded-md object-contain shadow-card"
          />
        </picture>
      )}
    </div>
  );
}
