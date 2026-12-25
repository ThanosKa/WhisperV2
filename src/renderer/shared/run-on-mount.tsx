import type { EffectCallback } from "react";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";

export function RunOnMount({ run }: { run: EffectCallback }) {
  useMountEffect(run);
  return null;
}
