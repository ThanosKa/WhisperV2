"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import * as React from "react";
import { usePortalContainer } from "@proto/lib/portal-container";
import { cn } from "@proto/lib/cn";
import { ScrollArea } from "@proto/ui/scroll-area";

function withSlot<Render>({ render, slot }: { render: Render; slot: string }) {
  return React.isValidElement<{ "data-slot"?: string }>(render)
    ? React.cloneElement(render, { "data-slot": slot })
    : render;
}

function Popover(props: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger({ render, ...props }: PopoverPrimitive.Trigger.Props) {
  return (
    <PopoverPrimitive.Trigger
      data-slot="popover-trigger"
      render={withSlot({ render, slot: "popover-trigger" })}
      {...props}
    />
  );
}

function PopoverClose({ render, ...props }: PopoverPrimitive.Close.Props) {
  return (
    <PopoverPrimitive.Close
      data-slot="popover-close"
      render={withSlot({ render, slot: "popover-close" })}
      {...props}
    />
  );
}

function PopoverPortal(props: PopoverPrimitive.Portal.Props) {
  const fallback = usePortalContainer();
  return <PopoverPrimitive.Portal data-slot="popover-portal" {...props} container={props.container ?? fallback} />;
}

function PopoverPositioner({
  className,
  sideOffset = 8,
  collisionPadding = 16,
  ...props
}: PopoverPrimitive.Positioner.Props) {
  return (
    <PopoverPrimitive.Positioner
      data-slot="popover-positioner"
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn("isolate z-50", className)}
      {...props}
    />
  );
}

function PopoverPopup({
  className,
  children,
  body = true,
  ...props
}: PopoverPrimitive.Popup.Props & { body?: boolean }) {
  return (
    <PopoverPrimitive.Popup
      data-slot="popover-popup"
      className={cn(
        "flex max-h-(--available-height) w-72 max-w-(--available-width) origin-(--transform-origin) flex-col overflow-hidden rounded-xl border border-transparent bg-popover text-body text-popover-foreground shadow-popover",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "transition-[opacity,scale] duration-base",
        "data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-fast",
        "motion-safe:data-starting-style:scale-[0.97] motion-safe:data-ending-style:scale-[0.97]",
        className,
      )}
      {...props}
    >
      {body ? (
        <ScrollArea
          data-slot="popover-scroll-area"
          className={cn(
            "rounded-[inherit]",
            "has-[>[data-slot=scroll-area-viewport]:focus-visible]:-outline-offset-2",
          )}
          viewportClassName="overscroll-contain data-has-overflow-y:pe-0 [&>[data-slot=scroll-area-content]]:min-w-0!"
        >
          <div data-slot="popover-body" className="flex flex-col gap-3 p-4">
            {children}
          </div>
        </ScrollArea>
      ) : (
        children
      )}
    </PopoverPrimitive.Popup>
  );
}

type PopoverContentProps = PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    | "side"
    | "sideOffset"
    | "align"
    | "alignOffset"
    | "collisionPadding"
    | "anchor"
  > & {
    /** The element the popover renders into. Defaults to `document.body`. */
    container?: PopoverPrimitive.Portal.Props["container"];
  };

function PopoverContent({
  side,
  sideOffset,
  align,
  alignOffset,
  collisionPadding,
  anchor,
  container,
  ...props
}: PopoverContentProps) {
  return (
    <PopoverPortal container={container}>
      <PopoverPositioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        collisionPadding={collisionPadding}
        anchor={anchor}
      >
        <PopoverPopup data-slot="popover-content" {...props} />
      </PopoverPositioner>
    </PopoverPortal>
  );
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-0.5", className)}
      {...props}
    />
  );
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn("text-body font-medium", className)}
      {...props}
    />
  );
}

function PopoverDescription({
  className,
  ...props
}: PopoverPrimitive.Description.Props) {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={cn("text-small text-pretty text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverPopup,
  PopoverPortal,
  PopoverPositioner,
  PopoverTitle,
  PopoverTrigger,
  type PopoverContentProps,
};
