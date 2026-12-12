"use client";

import { toast as toastManager } from "@whisper/ui/components/toast";

type ToastInput = {
  title: string;
  description?: string;
  variant?: "default" | "error";
};

export function toast({ title, description, variant = "default" }: ToastInput) {
  return toastManager.add({
    title,
    ...(description === undefined ? {} : { description }),
    ...(variant === "error" ? { type: "error" } : {}),
  });
}
