"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";

type CheckboxProps = Omit<
  CheckboxPrimitive.Root.Props,
  "className" | "children"
> & { className?: string };

function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "relative inline-flex size-4 shrink-0 items-center justify-center rounded-sm border border-transparent bg-secondary text-primary-foreground shadow-control [-webkit-tap-highlight-color:transparent]",
        "after:absolute after:-inset-1",
        "transition-[background-color,box-shadow]",
        "hover:not-data-disabled:bg-muted",
        "data-checked:bg-primary data-checked:shadow-primary data-indeterminate:bg-primary data-indeterminate:shadow-primary",
        "hover:not-data-disabled:data-checked:bg-primary/90 hover:not-data-disabled:data-indeterminate:bg-primary/90",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "data-invalid:ring-1 data-invalid:ring-destructive aria-invalid:ring-1 aria-invalid:ring-destructive",
        "data-invalid:data-checked:ring-2 data-invalid:data-indeterminate:ring-2 aria-invalid:data-checked:ring-2 aria-invalid:data-indeterminate:ring-2",
        "data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className={cn(
          "flex items-center justify-center",
          "transition-[opacity] duration-fast",
          "data-starting-style:opacity-0 data-ending-style:opacity-0",
        )}
        render={(indicatorProps, state) => (
          <span {...indicatorProps}>
            {state.indeterminate ? (
              <Minus aria-hidden strokeWidth={3} className="size-3" />
            ) : (
              <Check aria-hidden strokeWidth={3} className="size-3" />
            )}
          </span>
        )}
      />
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox, type CheckboxProps };
