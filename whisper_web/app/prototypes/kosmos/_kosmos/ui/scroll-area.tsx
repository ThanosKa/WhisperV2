"use client";

import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import * as React from "react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";

const InsideViewport = React.createContext(false);

type ScrollAreaProps = ScrollAreaPrimitive.Root.Props & {
  /** Fade out each edge that has hidden content past it. On by default. */
  fade?: boolean;
  /**
   * Lets the element that scrolls take keyboard focus while it overflows, so arrow keys scroll it. On by default.
   * Turn it off when every item inside takes focus and scrolls itself into view (a menu, a tab list).
   */
  focusable?: boolean;
  /** Classes for the element that scrolls. */
  viewportClassName?: string;
  /** A ref to the element that scrolls, to read or set its scroll position. */
  viewportRef?: React.Ref<HTMLDivElement> | undefined;
  /** Renders the element that scrolls as another element, such as `<nav aria-label="Main" />`. */
  viewportRender?: ScrollAreaPrimitive.Viewport.Props["render"];
};

function scrollFocusedIntoView(event: React.FocusEvent<HTMLElement>) {
  const viewport = event.currentTarget;
  const target = event.target;
  if (target === viewport) return;
  const box = target.getBoundingClientRect();
  const view = viewport.getBoundingClientRect();
  const style = getComputedStyle(viewport);
  const inset = (property: string) =>
    Number.parseFloat(style.getPropertyValue(property)) || 0;
  const hidden =
    box.top < view.top + inset("scroll-padding-top") ||
    box.bottom > view.bottom - inset("scroll-padding-bottom") ||
    box.left < view.left + inset("scroll-padding-left") ||
    box.right > view.right - inset("scroll-padding-right");
  if (hidden) target.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function ScrollArea({
  className,
  children,
  fade = true,
  focusable = true,
  viewportClassName,
  viewportRef,
  viewportRender,
  ...props
}: ScrollAreaProps) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn(
        "relative flex min-h-0 flex-col rounded-lg",
        "has-[>[data-slot=scroll-area-viewport]:focus-visible]:outline-2 has-[>[data-slot=scroll-area-viewport]:focus-visible]:outline-offset-2 has-[>[data-slot=scroll-area-viewport]:focus-visible]:outline-ring",
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        ref={viewportRef}
        render={viewportRender}
        data-slot="scroll-area-viewport"
        onFocusCapture={scrollFocusedIntoView}
        {...(focusable ? null : { tabIndex: -1 })}
        className={cn(
          "relative min-h-0 flex-auto overscroll-x-contain rounded-[inherit] outline-none",
          "data-has-overflow-x:pb-3 data-has-overflow-y:pe-3",
          fade ? "scroll-p-10" : "scroll-p-1",
          fade && [
            "mask-t-from-[calc(100%-min(2rem,var(--scroll-area-overflow-y-start)))] mask-b-from-[calc(100%-min(2rem,var(--scroll-area-overflow-y-end)))]",
            "mask-l-from-[calc(100%-min(2rem,var(--scroll-area-overflow-x-start)))] mask-r-from-[calc(100%-min(2rem,var(--scroll-area-overflow-x-end)))]",
            "rtl:mask-l-from-[calc(100%-min(2rem,var(--scroll-area-overflow-x-end)))] rtl:mask-r-from-[calc(100%-min(2rem,var(--scroll-area-overflow-x-start)))]",
          ],
          viewportClassName,
        )}
      >
        <ScrollAreaPrimitive.Content data-slot="scroll-area-content">
          <InsideViewport value>{children}</InsideViewport>
        </ScrollAreaPrimitive.Content>
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar orientation="vertical" />
      <ScrollBar orientation="horizontal" />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: ScrollAreaPrimitive.Scrollbar.Props) {
  const insideViewport = React.use(InsideViewport);
  if (insideViewport) return null;
  return (
    <ScrollAreaPrimitive.Scrollbar
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      className={cn(
        "m-1 flex touch-none rounded-full bg-muted select-none",
        "before:absolute before:-inset-1 before:content-['']",
        orientation === "vertical" ? "w-1.5" : "h-1.5",
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className={cn(
          "rounded-full bg-scrollbar-thumb",
          orientation === "vertical"
            ? "h-(--scroll-area-thumb-height) w-full"
            : "h-full w-(--scroll-area-thumb-width)",
        )}
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}

export { ScrollArea, ScrollBar, type ScrollAreaProps };
