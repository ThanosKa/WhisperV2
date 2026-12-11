"use client";

import { useEffectEvent } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";

export function RunAfter({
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
