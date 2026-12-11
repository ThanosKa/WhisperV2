"use client";

import { useRef } from "react";
import { Toaster as KosmosToaster } from "@/components/ui/toast";

export function AppToaster() {
  const aboveOverlays = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={aboveOverlays} className="relative z-60" />
      <KosmosToaster limit={1} timeout={5000} container={aboveOverlays} />
    </>
  );
}
