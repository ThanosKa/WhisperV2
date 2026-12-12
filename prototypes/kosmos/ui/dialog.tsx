"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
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

function Dialog(props: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({ render, ...props }: DialogPrimitive.Trigger.Props) {
  return (
    <DialogPrimitive.Trigger
      data-slot="dialog-trigger"
      render={withSlot({ render, slot: "dialog-trigger" })}
      {...props}
    />
  );
}

function DialogPortal(props: DialogPrimitive.Portal.Props) {
  const fallback = usePortalContainer();
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} container={props.container ?? fallback} />;
}

function DialogClose({ render, ...props }: DialogPrimitive.Close.Props) {
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      render={withSlot({ render, slot: "dialog-close" })}
      {...props}
    />
  );
}

function DialogBackdrop({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-backdrop"
      className={cn(
        "fixed inset-0 z-50 bg-scrim supports-[-webkit-touch-callout:none]:absolute",
        "transition-opacity duration-overlay data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-fast",
        className,
      )}
      {...props}
    />
  );
}

function DialogViewport({
  className,
  ...props
}: DialogPrimitive.Viewport.Props) {
  return (
    <DialogPrimitive.Viewport
      data-slot="dialog-viewport"
      className={cn(
        "pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4",
        className,
      )}
      {...props}
    />
  );
}

function DialogPopup({ className, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Popup
      data-slot="dialog-popup"
      className={cn(
        "group/dialog pointer-events-auto relative flex max-h-full w-full max-w-[30rem] min-w-0 flex-col rounded-xl border border-transparent bg-popover text-body text-popover-foreground shadow-modal",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "transition-[opacity,scale] duration-overlay",
        "data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-fast",
        "motion-safe:data-starting-style:scale-95 motion-safe:data-ending-style:scale-95",
        className,
      )}
      {...props}
    />
  );
}

type DialogContentProps = DialogPrimitive.Popup.Props & {
  /** Shows a close button in the top corner. Turn it off only when the footer has a way out. */
  showCloseButton?: boolean;
  /** The element the dialog renders into. Defaults to `document.body`. */
  container?: DialogPrimitive.Portal.Props["container"];
};

function DialogContent({
  className,
  children,
  showCloseButton = true,
  container,
  ...props
}: DialogContentProps) {
  return (
    <DialogPortal container={container}>
      <DialogBackdrop />
      <DialogViewport>
        <DialogPopup
          data-slot="dialog-content"
          data-close-button={showCloseButton ? "" : undefined}
          className={className}
          {...props}
        >
          {children}
          {showCloseButton ? (
            <DialogPrimitive.Close
              data-slot="dialog-close"
              aria-label="Close"
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="absolute end-4 top-5 text-muted-foreground after:absolute after:-inset-1.5"
                />
              }
            >
              <XIcon aria-hidden />
            </DialogPrimitive.Close>
          ) : null}
        </DialogPopup>
      </DialogViewport>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex shrink-0 flex-col gap-1 px-5 pt-5 group-data-close-button/dialog:pe-12",
        className,
      )}
      {...props}
    />
  );
}

function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <ScrollArea
      data-slot="dialog-body-scroll-area"
      className={cn(
        "m-1 min-h-0 flex-1",
        "has-[>[data-slot=scroll-area-viewport]:focus-visible]:-outline-offset-2",
      )}
      viewportClassName="overscroll-contain data-has-overflow-y:pe-0 [&>[data-slot=scroll-area-content]]:min-w-0!"
    >
      <div
        data-slot="dialog-body"
        className={cn("px-4 pt-3 pb-1", className)}
        {...props}
      />
    </ScrollArea>
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "mt-5 flex shrink-0 flex-col-reverse gap-2 rounded-b-[inherit] border-t border-input bg-muted/50 dark:border-input/50 px-5 py-4 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-title text-balance", className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-small text-pretty text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogBackdrop,
  DialogPopup,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  DialogViewport,
  type DialogContentProps,
};
