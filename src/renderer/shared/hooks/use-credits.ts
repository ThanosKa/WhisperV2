import { useState } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { Credits } from "@/shared/credits";

export function useCredits(): Credits | null {
  const [credits, setCredits] = useState<Credits | null>(null);

  useIpcEvent({ channel: "credits:changed", listener: setCredits });
  useMountEffect(() => {
    let cancelled = false;
    window.api.settings
      .getCredits()
      .then((loaded) => {
        if (!cancelled) setCredits(loaded);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  });

  return credits;
}
