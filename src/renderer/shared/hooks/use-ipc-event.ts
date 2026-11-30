import { useEffect, useEffectEvent } from "react";
import type { EventArgs, EventChannel } from "@/shared/ipc";

/**
 * Listens to an event from main while the component is mounted: subscribes on mount, unsubscribes
 * on unmount. The only way a React component listens to main. The listener always sees the latest
 * props and state; changing it does not subscribe again.
 */
export function useIpcEvent<C extends EventChannel>({
  channel,
  listener,
}: {
  channel: C;
  listener: (...args: EventArgs[C]) => void;
}): void {
  const onEvent = useEffectEvent(listener);
  useEffect(
    () =>
      window.api.events.on({
        channel,
        listener: (...args: EventArgs[C]) => onEvent(...args),
      }),
    [channel],
  );
}
