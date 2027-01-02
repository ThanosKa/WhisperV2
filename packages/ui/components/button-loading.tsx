"use client";

import { useMountEffect } from "@whisper/ui/hooks/use-mount-effect";

let region: HTMLElement | null = null;
let pendingButtons = 0;

function loadingRegion() {
  if (region?.isConnected) return region;
  region = document.createElement("div");
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  region.className = "sr-only";
  document.body.append(region);
  return region;
}

function ButtonLoading() {
  useMountEffect(() => {
    const live = loadingRegion();
    pendingButtons += 1;
    const timer = setTimeout(() => {
      live.textContent = "Loading";
    }, 100);
    return () => {
      clearTimeout(timer);
      pendingButtons -= 1;
      if (pendingButtons === 0) live.textContent = "";
    };
  });
  return null;
}

export { ButtonLoading };
