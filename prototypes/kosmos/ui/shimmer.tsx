import type * as React from "react";
import { cn } from "@proto/lib/cn";

type ShimmerProps = React.ComponentProps<"span"> & {
  /** Whether the light sweeps. Set it to false when the work is done and the text should settle. */
  active?: boolean;
};

function Shimmer({ active = true, className, ...props }: ShimmerProps) {
  return (
    <span
      data-slot="shimmer"
      data-active={active ? "" : undefined}
      className={cn(
        "text-muted-foreground",
        "motion-safe:data-active:animate-shimmer motion-safe:data-active:bg-linear-to-r motion-safe:data-active:from-muted-foreground motion-safe:data-active:from-40% motion-safe:data-active:via-foreground motion-safe:data-active:via-50% motion-safe:data-active:to-muted-foreground motion-safe:data-active:to-60% motion-safe:data-active:bg-[length:250%_100%] motion-safe:data-active:bg-clip-text motion-safe:data-active:text-transparent",
        "forced-colors:bg-none forced-colors:text-[CanvasText]",
        className,
      )}
      {...props}
    />
  );
}

export { Shimmer, type ShimmerProps };
