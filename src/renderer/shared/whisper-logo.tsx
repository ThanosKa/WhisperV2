import { cn } from "@whisper/ui/lib/cn";
import type { ComponentProps } from "react";

export const WhisperLogo = ({ className, ...props }: ComponentProps<"svg">) => (
  <svg
    aria-hidden
    viewBox="8 3.51 30 40.98"
    fill="currentColor"
    className={cn("h-5 w-auto shrink-0", className)}
    {...props}
  >
    <path d="M17.99 44.49C11.69 39.56 8 32 8 24C8 16 11.69 8.44 17.99 3.51L22.61 9.42C18.12 12.93 15.5 18.31 15.5 24C15.5 29.69 18.12 35.07 22.61 38.58ZM38 24C38 27.87 34.87 31 31 31C27.13 31 24 27.87 24 24C24 20.13 27.13 17 31 17C34.87 17 38 20.13 38 24Z" />
  </svg>
);
