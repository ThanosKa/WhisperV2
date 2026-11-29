"use client";

import { Toast as ToastPrimitive } from "@base-ui/react/toast";
// lucide-react stays on 0.294 (pnpm-workspace.yaml), where these icons have their older names.
import {
  AlertCircle as CircleAlert,
  AlertTriangle as TriangleAlert,
  CheckCircle2 as CircleCheck,
  Info,
  Loader2 as LoaderCircle,
  X,
} from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

const toast = ToastPrimitive.createToastManager();

const createToastManager = ToastPrimitive.createToastManager;

const useToastManager = ToastPrimitive.useToastManager;

function ToastProvider(props: ToastPrimitive.Provider.Props) {
  return <ToastPrimitive.Provider {...props} />;
}

function ToastPortal(props: ToastPrimitive.Portal.Props) {
  return <ToastPrimitive.Portal data-slot="toast-portal" {...props} />;
}

function ToastViewport({ className, ...props }: ToastPrimitive.Viewport.Props) {
  return (
    <ToastPrimitive.Viewport
      data-slot="toast-viewport"
      className={cn(
        "fixed inset-x-4 bottom-4 z-50 mx-auto sm:start-auto sm:end-4 sm:mx-0 sm:w-[22.5rem]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
      {...props}
    />
  );
}

function Toast({
  className,
  swipeDirection = ["down", "right"],
  ...props
}: ToastPrimitive.Root.Props) {
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      swipeDirection={swipeDirection}
      className={cn(
        "group/toast absolute inset-x-0 bottom-0 z-[calc(1000-var(--toast-index))] origin-bottom rounded-xl border border-transparent bg-popover text-body text-popover-foreground shadow-popover select-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "[--gap:0.5rem] [--peek:0.5rem] [--scale:calc(max(0,1-(var(--toast-index)*0.05)))] [--shrink:calc(1-var(--scale))]",
        "[--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+var(--toast-index)*var(--gap)*-1+var(--toast-swipe-movement-y))]",
        "h-(--toast-height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]",
        "motion-safe:h-(--height) motion-safe:[transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))]",
        "motion-safe:data-expanded:h-(--toast-height) motion-safe:data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]",
        "after:absolute after:inset-x-0 after:top-full after:h-[calc(var(--gap)+1px)] after:content-['']",
        "transition-opacity duration-slow data-ending-style:duration-fast",
        "motion-safe:transition-[transform,opacity,height] motion-safe:ease-[var(--ease-power3-out),var(--ease-power3-out),var(--ease-smooth-in-out)]",
        "data-starting-style:opacity-0 data-ending-style:opacity-0 data-limited:opacity-0",
        "motion-safe:data-starting-style:[transform:translateY(150%)]",
        "motion-safe:[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(150%)]",
        "motion-safe:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
        "motion-safe:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
        className,
      )}
      {...props}
    />
  );
}

function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      data-slot="toast-content"
      className={cn(
        "flex h-full items-start gap-3 overflow-hidden py-3 ps-3.5 pe-3",
        "transition-opacity duration-base motion-safe:data-behind:not-data-expanded:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

function ToastTitle({ className, ...props }: ToastPrimitive.Title.Props) {
  return (
    <ToastPrimitive.Title
      data-slot="toast-title"
      className={cn(
        "text-body font-medium text-pretty wrap-break-word",
        className,
      )}
      {...props}
    />
  );
}

function ToastDescription({
  className,
  ...props
}: ToastPrimitive.Description.Props) {
  return (
    <ToastPrimitive.Description
      data-slot="toast-description"
      className={cn(
        "text-small text-pretty wrap-break-word text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function ToastAction({ className, ...props }: ToastPrimitive.Action.Props) {
  return (
    <ToastPrimitive.Action
      data-slot="toast-action"
      render={<Button variant="secondary" size="sm" />}
      className={cn(
        "h-auto min-h-6 max-w-full shrink-0 py-1 text-start whitespace-normal",
        className,
      )}
      {...props}
    />
  );
}

function ToastClose({
  className,
  children,
  ...props
}: ToastPrimitive.Close.Props) {
  return (
    <ToastPrimitive.Close
      data-slot="toast-close"
      aria-label="Close notification"
      render={<Button variant="ghost" size="icon-sm" />}
      className={cn(
        "relative -me-1 shrink-0 text-muted-foreground after:absolute after:-inset-1.5",
        className,
      )}
      {...props}
    >
      {children ?? <X aria-hidden />}
    </ToastPrimitive.Close>
  );
}

const toastIcons: Partial<Record<string, React.ReactNode>> = {
  success: <CircleCheck aria-hidden className="text-success" />,
  error: (
    <>
      <CircleAlert aria-hidden className="text-destructive" />
      <span className="sr-only">Error:</span>
    </>
  ),
  warning: (
    <>
      <TriangleAlert aria-hidden className="text-warning" />
      <span className="sr-only">Warning:</span>
    </>
  ),
  info: <Info aria-hidden className="text-muted-foreground" />,
  loading: (
    <LoaderCircle
      aria-hidden
      className="text-muted-foreground motion-safe:animate-spin motion-reduce:animate-pulse"
    />
  ),
};

function ToastIcon({
  type,
  className,
}: {
  type: string | undefined;
  className?: string;
}) {
  const icon = type ? toastIcons[type] : undefined;
  if (!icon) return null;
  return (
    <span
      data-slot="toast-icon"
      className={cn("flex h-5 shrink-0 items-center [&_svg]:size-4", className)}
    >
      {icon}
    </span>
  );
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager();
  return toasts.map((item) => {
    const action = item.actionProps ? (
      <ToastAction className={item.description ? undefined : "max-w-[45%]"} />
    ) : null;
    const label =
      typeof item.description === "string" ? item.description : "Notification";
    return (
      <Toast
        key={item.id}
        toast={item}
        aria-label={item.title ? undefined : label}
      >
        <ToastContent>
          <ToastIcon type={item.type} />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
            <ToastTitle />
            <ToastDescription />
            {item.description && action ? (
              <div className="mt-2">{action}</div>
            ) : null}
          </div>
          {item.description ? null : action}
          <ToastClose />
        </ToastContent>
      </Toast>
    );
  });
}

type ToasterProps = ToastPrimitive.Provider.Props & {
  /** The element the toasts render into. Defaults to `document.body`. */
  container?: ToastPrimitive.Portal.Props["container"];
};

function Toaster({
  children,
  toastManager = toast,
  container,
  ...props
}: ToasterProps) {
  return (
    <ToastProvider toastManager={toastManager} {...props}>
      {children}
      <ToastPortal container={container}>
        <ToastViewport>
          <ToastList />
        </ToastViewport>
      </ToastPortal>
    </ToastProvider>
  );
}

export {
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastIcon,
  ToastList,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  Toaster,
  createToastManager,
  toast,
  useToastManager,
  type ToasterProps,
};
