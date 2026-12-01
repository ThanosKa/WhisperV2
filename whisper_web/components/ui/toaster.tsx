"use client";

import { Toaster as KosmosToaster } from "@/components/ui/toast";

export function Toaster() {
  return <KosmosToaster limit={1} timeout={5000} />;
}
