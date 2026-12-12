"use client";

import * as React from "react";
import { useMountEffect } from "@whisper/ui/hooks/use-mount-effect";

function useMounted() {
  const [mounted, setMounted] = React.useState(false);
  useMountEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  });
  return mounted;
}

export { useMounted };
