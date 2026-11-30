"use client";

import { toast as toastManager } from "@/components/ui/toast";

type ToastInput = {
  title: string;
  description?: string;
  variant?: "default" | "destructive";
};

function toast({ title, description, variant = "default" }: ToastInput) {
  return toastManager.add({
    title,
    ...(description === undefined ? {} : { description }),
    ...(variant === "destructive" ? { type: "error" } : {}),
  });
}

function useToast() {
  return { toast };
}

export { useToast, toast };
