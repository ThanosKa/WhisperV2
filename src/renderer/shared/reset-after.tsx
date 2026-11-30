import { useEffectEvent } from "react";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";

export function ResetAfter({
  ms,
  onElapsed,
}: {
  ms: number;
  onElapsed: () => void;
}) {
  const elapsed = useEffectEvent(onElapsed);
  useMountEffect(() => {
    const timer = setTimeout(() => elapsed(), ms);
    return () => clearTimeout(timer);
  });
  return null;
}
