"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import * as React from "react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";
import { ScrollArea } from "@/app/prototypes/kosmos/_kosmos/ui/scroll-area";

const TabsOrientation =
  React.createContext<TabsPrimitive.Root.Props["orientation"]>("horizontal");

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsOrientation value={orientation}>
      <TabsPrimitive.Root
        data-slot="tabs"
        orientation={orientation}
        className={cn(
          "flex flex-col gap-4 data-[orientation=vertical]:flex-row",
          className,
        )}
        {...props}
      />
    </TabsOrientation>
  );
}

function TabsList({
  className,
  children,
  activateOnFocus = true,
  ...props
}: TabsPrimitive.List.Props) {
  const orientation = React.use(TabsOrientation);
  const list = (
    <TabsPrimitive.List
      data-slot="tabs-list"
      activateOnFocus={activateOnFocus}
      className={cn(
        "group/tabs-list relative flex shrink-0 items-center gap-1",
        "data-[orientation=horizontal]:border-b data-[orientation=horizontal]:border-border",
        "data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch data-[orientation=vertical]:border-s data-[orientation=vertical]:border-border",
        className,
      )}
      {...props}
    >
      {children}
      <TabsPrimitive.Indicator
        data-slot="tabs-indicator"
        renderBeforeHydration
        className={cn(
          "pointer-events-none absolute bg-primary motion-reduce:hidden",
          "transition-[translate,width,height] duration-slow ease-smooth-in-out",
          "data-[orientation=horizontal]:top-0 data-[orientation=horizontal]:left-0 data-[orientation=horizontal]:h-0.5 data-[orientation=horizontal]:w-(--active-tab-width) data-[orientation=horizontal]:translate-x-(--active-tab-left) data-[orientation=horizontal]:translate-y-[calc(var(--active-tab-top)+var(--active-tab-height)-100%)]",
          "data-[orientation=vertical]:top-0 data-[orientation=vertical]:-start-px data-[orientation=vertical]:w-0.5 data-[orientation=vertical]:h-(--active-tab-height) data-[orientation=vertical]:translate-y-(--active-tab-top)",
        )}
      />
    </TabsPrimitive.List>
  );
  if (orientation === "vertical") return list;
  return (
    <ScrollArea
      data-slot="tabs-scroll-area"
      focusable={false}
      className="min-w-0 shrink-0 rounded-none"
    >
      {list}
    </ScrollArea>
  );
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-transparent px-2 text-body font-medium whitespace-nowrap text-muted-foreground [-webkit-tap-highlight-color:transparent]",
        "transition-[color] hover:not-data-disabled:text-foreground data-active:text-foreground",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        "data-disabled:opacity-50",
        "group-data-[orientation=vertical]/tabs-list:h-8 group-data-[orientation=vertical]/tabs-list:justify-start group-data-[orientation=vertical]/tabs-list:px-3",
        "after:pointer-events-none after:absolute after:bg-primary after:opacity-0 after:transition-opacity motion-safe:after:hidden data-active:after:opacity-100",
        "group-data-[orientation=horizontal]/tabs-list:after:inset-x-0 group-data-[orientation=horizontal]/tabs-list:after:bottom-0 group-data-[orientation=horizontal]/tabs-list:after:h-0.5",
        "group-data-[orientation=vertical]/tabs-list:after:inset-y-0 group-data-[orientation=vertical]/tabs-list:after:-start-px group-data-[orientation=vertical]/tabs-list:after:w-0.5",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn(
        "min-w-0 flex-1 text-body wrap-break-word focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
