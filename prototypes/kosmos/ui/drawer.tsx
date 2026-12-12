"use client";

import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { XIcon } from "lucide-react";
import * as React from "react";
import { usePortalContainer } from "@proto/lib/portal-container";
import { cn } from "@proto/lib/cn";
import { Button } from "@proto/ui/button";
import { ScrollArea } from "@proto/ui/scroll-area";

function withSlot<Render>({ render, slot }: { render: Render; slot: string }) {
  return React.isValidElement<{ "data-slot"?: string }>(render)
    ? React.cloneElement(render, { "data-slot": slot })
    : render;
}

const DrawerModalContext =
  React.createContext<DrawerPrimitive.Root.Props["modal"]>(true);

function Drawer({
  swipeDirection = "right",
  modal = true,
  ...props
}: DrawerPrimitive.Root.Props) {
  return (
    <DrawerModalContext.Provider value={modal}>
      <DrawerPrimitive.Root
        data-slot="drawer"
        swipeDirection={swipeDirection}
        modal={modal}
        {...props}
      />
    </DrawerModalContext.Provider>
  );
}

function DrawerTrigger({ render, ...props }: DrawerPrimitive.Trigger.Props) {
  return (
    <DrawerPrimitive.Trigger
      data-slot="drawer-trigger"
      render={withSlot({ render, slot: "drawer-trigger" })}
      {...props}
    />
  );
}

function DrawerPortal(props: DrawerPrimitive.Portal.Props) {
  const fallback = usePortalContainer();
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} container={props.container ?? fallback} />;
}

function DrawerClose({ render, ...props }: DrawerPrimitive.Close.Props) {
  return (
    <DrawerPrimitive.Close
      data-slot="drawer-close"
      render={withSlot({ render, slot: "drawer-close" })}
      {...props}
    />
  );
}

function DrawerBackdrop({
  className,
  ...props
}: DrawerPrimitive.Backdrop.Props) {
  return (
    <DrawerPrimitive.Backdrop
      data-slot="drawer-backdrop"
      className={cn(
        "fixed inset-0 z-50 bg-scrim opacity-[calc(1-var(--drawer-swipe-progress,0))] supports-[-webkit-touch-callout:none]:absolute",
        "transition-opacity duration-slow data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-fast data-swiping:transition-none",
        className,
      )}
      {...props}
    />
  );
}

function DrawerViewport({
  className,
  ...props
}: DrawerPrimitive.Viewport.Props) {
  return (
    <DrawerPrimitive.Viewport
      data-slot="drawer-viewport"
      className={cn("pointer-events-none fixed inset-0 z-50", className)}
      {...props}
    />
  );
}

function DrawerPopup({
  className,
  initialFocus,
  ref,
  ...props
}: DrawerPrimitive.Popup.Props) {
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  return (
    <DrawerPrimitive.Popup
      data-slot="drawer-popup"
      ref={(node) => {
        popupRef.current = node;
        if (typeof ref === "function") return ref(node);
        if (ref) ref.current = node;
      }}
      initialFocus={
        initialFocus ??
        ((openType) => (openType === "touch" ? popupRef.current : true))
      }
      className={cn(
        "group/drawer pointer-events-auto fixed flex min-h-0 flex-col border border-transparent bg-popover text-body text-popover-foreground shadow-modal",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "data-[swipe-direction=left]:inset-y-2 data-[swipe-direction=left]:left-2 data-[swipe-direction=right]:inset-y-2 data-[swipe-direction=right]:right-2",
        "data-[swipe-direction=left]:w-[calc(100%-1rem)] data-[swipe-direction=right]:w-[calc(100%-1rem)] sm:data-[swipe-direction=left]:max-w-96 sm:data-[swipe-direction=right]:max-w-96",
        "data-[swipe-direction=left]:rounded-xl data-[swipe-direction=right]:rounded-xl",
        "data-[swipe-direction=down]:inset-x-0 data-[swipe-direction=down]:bottom-0 data-[swipe-direction=down]:rounded-t-3xl",
        "data-[swipe-direction=up]:inset-x-0 data-[swipe-direction=up]:top-0 data-[swipe-direction=up]:rounded-b-3xl",
        "data-[swipe-direction=down]:max-h-[calc(100%-3rem)] data-[swipe-direction=up]:max-h-[calc(100%-3rem)]",
        "data-[swipe-direction=down]:mx-auto data-[swipe-direction=down]:max-w-xl data-[swipe-direction=up]:mx-auto data-[swipe-direction=up]:max-w-xl",
        "data-[swipe-direction=down]:pb-[env(safe-area-inset-bottom)]",
        "[transform:translate3d(var(--drawer-swipe-movement-x,0px),calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)),0)] data-swiping:select-none",
        "data-[swipe-direction=right]:[--drawer-closed:translate3d(calc(100%+0.5rem+2px),0,0)] data-[swipe-direction=left]:[--drawer-closed:translate3d(calc(-100%-0.5rem-2px),0,0)]",
        "data-[swipe-direction=down]:[--drawer-closed:translate3d(0,calc(100%+2px),0)] data-[swipe-direction=up]:[--drawer-closed:translate3d(0,calc(-100%-2px),0)]",
        "transition-[transform,opacity] duration-slow data-ending-style:duration-fast data-swiping:transition-none",
        "motion-safe:data-starting-style:[transform:var(--drawer-closed)] motion-safe:data-ending-style:[transform:var(--drawer-closed)]",
        "motion-reduce:data-starting-style:opacity-0 motion-reduce:data-ending-style:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

type DrawerContentProps = DrawerPrimitive.Popup.Props & {
  /** Shows a close button in the top corner. Turn it off only when the footer has a way out. */
  showCloseButton?: boolean;
  /** The element the drawer renders into. Defaults to `document.body`. */
  container?: DrawerPrimitive.Portal.Props["container"];
};

function DrawerContent({
  className,
  children,
  showCloseButton = true,
  container,
  ...props
}: DrawerContentProps) {
  const modal = React.useContext(DrawerModalContext);
  return (
    <DrawerPortal container={container}>
      {modal === true ? <DrawerBackdrop /> : null}
      <DrawerViewport>
        <DrawerPopup
          data-slot="drawer-content"
          data-close-button={showCloseButton ? "" : undefined}
          className={className}
          {...props}
        >
          <div
            aria-hidden
            data-slot="drawer-handle"
            className="hidden shrink-0 justify-center pt-2 group-data-[swipe-direction=down]/drawer:flex group-data-[swipe-direction=up]/drawer:order-last group-data-[swipe-direction=up]/drawer:flex group-data-[swipe-direction=up]/drawer:pt-0 group-data-[swipe-direction=up]/drawer:pb-2"
          >
            <div className="h-1 w-9 rounded-full bg-muted-foreground/30" />
          </div>
          <DrawerPrimitive.Content
            data-slot="drawer-inner"
            className="relative flex min-h-0 flex-1 flex-col group-data-swiping/drawer:select-none"
          >
            {children}
            {showCloseButton ? (
              <DrawerPrimitive.Close
                data-slot="drawer-close"
                aria-label="Close"
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="absolute end-4 top-5 text-muted-foreground group-data-[swipe-direction=down]/drawer:top-3 after:absolute after:-inset-1.5"
                  />
                }
              >
                <XIcon aria-hidden />
              </DrawerPrimitive.Close>
            ) : null}
          </DrawerPrimitive.Content>
        </DrawerPopup>
      </DrawerViewport>
    </DrawerPortal>
  );
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn(
        "flex shrink-0 flex-col gap-1 px-5 pt-5 group-data-close-button/drawer:pe-12 group-data-[swipe-direction=down]/drawer:pt-3",
        className,
      )}
      {...props}
    />
  );
}

function DrawerBody({
  className,
  viewportRef,
  ...props
}: React.ComponentProps<"div"> & {
  viewportRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <ScrollArea
      data-slot="drawer-body-scroll-area"
      viewportRef={viewportRef}
      className={cn(
        "m-1 min-h-0 flex-1",
        "has-[>[data-slot=scroll-area-viewport]:focus-visible]:-outline-offset-2",
      )}
      viewportClassName="overscroll-contain data-has-overflow-y:pe-0"
    >
      <div
        data-slot="drawer-body"
        className={cn("px-4 pt-3 pb-4", className)}
        {...props}
      />
    </ScrollArea>
  );
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn(
        "mt-auto flex shrink-0 flex-col-reverse gap-2 rounded-b-[inherit] border-t border-input bg-muted/50 dark:border-input/50 px-5 py-4 sm:flex-row sm:justify-end",
        "group-data-[swipe-direction=down]/drawer:-mb-[env(safe-area-inset-bottom)] group-data-[swipe-direction=down]/drawer:pb-[calc(--spacing(4)+env(safe-area-inset-bottom))]",
        "group-data-[swipe-direction=down]/drawer:[[data-slot=drawer-header]+&]:mt-5 group-data-[swipe-direction=up]/drawer:[[data-slot=drawer-header]+&]:mt-5",
        className,
      )}
      {...props}
    />
  );
}

function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn("text-title text-balance", className)}
      {...props}
    />
  );
}

function DrawerDescription({
  className,
  ...props
}: DrawerPrimitive.Description.Props) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-small text-pretty text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerBackdrop,
  DrawerPopup,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
  DrawerViewport,
  type DrawerContentProps,
};
