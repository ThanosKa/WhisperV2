"use client";

import {
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  TriangleAlert,
  X,
} from "lucide-react";
import * as React from "react";
import {
  Toaster as Sonner,
  type ToastClassnames,
  type ToasterProps as SonnerProps,
} from "sonner";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";
import { cssVars } from "@/app/prototypes/kosmos/_kosmos/lib/css-vars";
import { buttonVariants } from "@/app/prototypes/kosmos/_kosmos/ui/button";

const buttonTransition = "transition-[background-color,scale,opacity]!";

const classNames: ToastClassnames = {
  toast: cn(
    "flex w-(--width) items-start gap-x-3 gap-y-2 rounded-xl border border-transparent bg-popover py-3 ps-3.5 pe-3 font-sans text-body text-popover-foreground shadow-popover select-none",
    "focus-visible:shadow-popover! focus-visible:outline-2! focus-visible:outline-offset-2 focus-visible:outline-ring!",
    "[&:has([data-description])]:flex-wrap [&:has([data-description])>[data-content]]:basis-[calc(100%-4rem)]",
    "[&:has([data-description])>[data-close-button]]:order-1 [&:has([data-description])>[data-button]]:order-2",
    "[&:has([data-description]):has(>[data-icon])>[data-cancel]]:ms-7",
    "[&:has([data-description]):has(>[data-icon]):not(:has(>[data-cancel]))>[data-action]]:ms-7",
    "[&[data-expanded=false][data-front=false]>*]:opacity-0",
    "motion-reduce:transition-opacity! motion-reduce:duration-slow! motion-reduce:data-[removed=true]:duration-fast!",
    "motion-reduce:data-[swipe-out=true]:opacity-0",
  ),
  icon: "relative flex h-5 w-4 shrink-0 items-center [&_svg]:size-4",
  content: "flex min-w-0 flex-1 flex-col gap-0.5",
  title: "text-body font-medium text-pretty wrap-break-word",
  description: "text-small text-pretty wrap-break-word text-muted-foreground",
  actionButton: cn(
    buttonVariants({ variant: "secondary", size: "sm" }),
    "self-center",
    buttonTransition,
  ),
  cancelButton: cn(
    buttonVariants({ variant: "ghost", size: "sm" }),
    "self-center",
    buttonTransition,
  ),
  closeButton: cn(
    "relative order-last -me-1 inline-flex size-6 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-3",
    "focus-visible:outline-2! focus-visible:outline-offset-2 focus-visible:outline-ring! after:absolute after:-inset-1.5",
    "transition-[background-color,color,opacity]!",
  ),
};

const icons: SonnerProps["icons"] = {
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
  close: <X aria-hidden />,
};

let mounted: symbol[] = [];
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function useFirstMounted(enabled: boolean) {
  const [key] = React.useState(() => Symbol("toaster"));
  React.useLayoutEffect(() => {
    if (!enabled) return;
    mounted = [...mounted, key];
    listeners.forEach((listener) => listener());
    return () => {
      mounted = mounted.filter((entry) => entry !== key);
      listeners.forEach((listener) => listener());
    };
  }, [enabled, key]);
  return React.useSyncExternalStore(
    subscribe,
    () => !enabled || mounted.length === 0 || mounted[0] === key,
    () => true,
  );
}

type ToasterProps = Omit<SonnerProps, "theme" | "richColors">;

const toastClassKeys: Record<keyof ToastClassnames, true> = {
  toast: true,
  title: true,
  description: true,
  loader: true,
  closeButton: true,
  cancelButton: true,
  actionButton: true,
  success: true,
  error: true,
  info: true,
  warning: true,
  loading: true,
  default: true,
  content: true,
  icon: true,
};
const isToastClassKey = (key: string): key is keyof ToastClassnames =>
  Object.hasOwn(toastClassKeys, key);

function mergeClassNames(extra: ToastClassnames = {}): ToastClassnames {
  const keys = new Set(
    [...Object.keys(classNames), ...Object.keys(extra)].filter(isToastClassKey),
  );
  return Object.fromEntries(
    [...keys].map((key) => [key, cn(classNames[key], extra[key])]),
  );
}

function Toaster({
  toastOptions,
  style,
  id,
  icons: iconOverrides,
  ...props
}: ToasterProps) {
  const shown = useFirstMounted(id === undefined);
  if (!shown) return null;
  return (
    <Sonner
      {...(id !== undefined && { id })}
      gap={8}
      offset={16}
      mobileOffset={16}
      closeButton
      icons={{ ...icons, ...iconOverrides }}
      style={{ ...cssVars({ "--width": "22.5rem" }), ...style }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: "Close notification",
        ...toastOptions,
        classNames: mergeClassNames(toastOptions?.classNames),
      }}
      {...props}
    />
  );
}

export { Toaster, type ToasterProps };
