// What a catalog cell knows about where it sits: its column, toasts in that column, and the
// glass window the desktop column draws its components in.
import { createContext, use, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "@proto/lib/cn";

export type Column = "desktop" | "dashboard" | "site";

export const ColumnContext = createContext<Column>("desktop");
export const useColumn = () => use(ColumnContext);

/** A toast in the column it was raised from. */
export function useNotify() {
  const column = useColumn();
  return {
    message: (text: string, description?: string) => toast(text, { toasterId: column, description }),
    success: (text: string, description?: string) => toast.success(text, { toasterId: column, description }),
    error: (text: string, description?: string) => toast.error(text, { toasterId: column, description }),
  };
}

/** One overlay window: the same data-slot as the scene, so glass.css draws today's glass on it. */
export function GlassWindow({
  children,
  pill,
  className,
  style,
  label,
}: {
  children: ReactNode;
  pill?: boolean;
  className?: string;
  style?: CSSProperties;
  label?: string;
}) {
  return (
    <section
      data-slot="overlay-window"
      data-window={pill ? "header" : "catalog"}
      aria-label={label}
      style={style}
      className={cn("relative overflow-hidden text-body text-foreground", pill ? "w-max px-2 py-1.5" : "p-3", className)}
    >
      {children}
    </section>
  );
}
