import { useEffectEvent } from "react";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { EventArgs, EventChannel } from "@/shared/ipc-channels";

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
