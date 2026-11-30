import { useState } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";

const CONTAINER =
  "relative box-border flex h-full w-full cursor-default select-none items-center justify-center overflow-auto rounded-lg border border-white-a40 bg-background p-3 text-foreground backdrop-blur-[25px] " +
  "before:absolute before:inset-0 before:-z-10 before:h-full before:w-full before:rounded-xl before:bg-black-a15 before:shadow-card before:blur-[10px] before:content-[''] " +
  "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-xs [&::-webkit-scrollbar-thumb]:bg-white-a20 [&::-webkit-scrollbar-thumb:hover]:bg-white-a30 [&::-webkit-scrollbar-track]:rounded-xs [&::-webkit-scrollbar-track]:bg-white-a5";

export function Screenshot() {
  const [screenshotData, setScreenshotData] = useState<string | null>(null);
  useIpcEvent({
    channel: "screenshot:data",
    listener: (data) => setScreenshotData(data),
  });

  return (
    <div
      className={CONTAINER}
      onMouseEnter={() => window.api.screenshot.cancelHide()}
      onMouseLeave={() => window.api.screenshot.hide()}
    >
      {screenshotData === null || screenshotData === "" ? (
        <div className="flex items-center justify-center p-5 text-caption text-white-a70">
          Loading screenshot...
        </div>
      ) : (
        <picture className="contents">
          <img
            src={`data:image/jpeg;base64,${screenshotData}`}
            alt="Screenshot"
            className="max-h-full max-w-full cursor-default select-none rounded-md object-contain shadow-screenshot"
          />
        </picture>
      )}
    </div>
  );
}
