"use client";

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import * as React from "react";
import { usePortalContainer } from "@proto/lib/portal-container";
import { cn } from "@proto/lib/cn";

function withSlot<Render>({ render, slot }: { render: Render; slot: string }) {
  return React.isValidElement<{ "data-slot"?: string }>(render)
    ? React.cloneElement(render, { "data-slot": slot })
    : render;
}

function TooltipProvider(props: TooltipPrimitive.Provider.Props) {
  return <TooltipPrimitive.Provider {...props} />;
}

function Tooltip(props: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root {...props} />;
}

function TooltipTrigger({ render, ...props }: TooltipPrimitive.Trigger.Props) {
  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      render={withSlot({ render, slot: "tooltip-trigger" })}
      {...props}
    />
  );
}

type TooltipContentProps = TooltipPrimitive.Popup.Props &
  Pick<
    TooltipPrimitive.Positioner.Props,
    "side" | "sideOffset" | "align" | "alignOffset"
  > & {
    /** Where the popup portals to. The other popups take this too; the catalog needs it per column. */
    container?: TooltipPrimitive.Portal.Props["container"];
  };

function TooltipContent({
  className,
  side = "top",
  sideOffset = 6,
  align = "center",
  alignOffset = 0,
  container,
  ...props
}: TooltipContentProps) {
  const portalFallback = usePortalContainer();
  return (
    <TooltipPrimitive.Portal container={container ?? portalFallback}>
      <TooltipPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        className="isolate z-50"
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            "w-fit max-w-[min(20rem,var(--available-width))] rounded-lg border border-transparent bg-popover px-2 py-1 text-small text-pretty text-popover-foreground shadow-popover",
            "origin-(--transform-origin) transition-[opacity,scale] duration-base",
            "data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-fast",
            "motion-safe:data-starting-style:scale-[0.97] motion-safe:data-ending-style:scale-[0.97]",
            "data-instant:duration-0",
            className,
          )}
          {...props}
        />
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
