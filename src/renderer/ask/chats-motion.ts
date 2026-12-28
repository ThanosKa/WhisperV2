import { cn } from "@whisper/ui/lib/cn";

export type ChatsPanel = "closed" | "open" | "closing";

export const chatsMotion = ({ isOpen }: { isOpen: boolean }) =>
  cn(
    "motion-safe:ease-power3-out motion-reduce:transition-none",
    isOpen ? "motion-safe:duration-slow" : "motion-safe:duration-base",
  );
