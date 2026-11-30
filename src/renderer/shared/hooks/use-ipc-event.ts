import { useEffectEvent } from "react";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { EventArgs, EventChannel } from "@/shared/ipc";

/**
 * Listens to an event from main while the component is mounted: subscribes on mount, unsubscribes
 * on unmount. The only way a React component listens to main. The listener always sees the latest
 * props and state; changing it does not subscribe again. The channel is read once, on mount: pass a
 * fixed channel, and key the component if it must follow a changing one.
 */
export function useIpcEvent<C extends EventChannel>({
  channel,
  listener,
}: {
  channel: C;
  listener: (...args: EventArgs[C]) => void;
}): void {
  const onEvent = useEffectEvent(listener);
  useMountEffect(() =>
    window.api.events.on({
      channel,
      listener: (...args: EventArgs[C]) => onEvent(...args),
    }),
  );
}
