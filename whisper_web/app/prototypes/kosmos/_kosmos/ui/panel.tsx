"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type * as React from "react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";

function Panel({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) {
  return useRender({
    defaultTagName: "div",
    render,
    props: mergeProps<"div">(
      {
        className: cn(
          "@container/panel flex min-w-0 flex-col rounded-2xl border border-transparent bg-muted p-1 text-foreground shadow-inset",
          className,
        ),
      },
      props,
    ),
    state: { slot: "panel" },
  });
}

function PanelHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="panel-header"
      className={cn(
        "grid grid-cols-1 items-center gap-x-3 px-4 pt-2 pb-2.5 @md/panel:grid-cols-[minmax(min(8rem,100%),1fr)_auto]",
        className,
      )}
      {...props}
    />
  );
}

function PanelTitle({
  className,
  render,
  ...props
}: useRender.ComponentProps<"h2">) {
  return useRender({
    defaultTagName: "h2",
    render,
    props: mergeProps<"h2">(
      {
        title: typeof props.children === "string" ? props.children : undefined,
        className: cn(
          "col-start-1 min-w-0 truncate text-body font-medium text-foreground",
          className,
        ),
      },
      props,
    ),
    state: { slot: "panel-title" },
  });
}

function PanelDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="panel-description"
      title={typeof props.children === "string" ? props.children : undefined}
      className={cn(
        "col-start-1 min-w-0 truncate text-small text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function PanelAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="panel-action"
      className={cn(
        "mt-2 flex min-w-0 flex-wrap items-center gap-1.5",
        "@md/panel:col-start-2 @md/panel:row-span-2 @md/panel:row-start-1 @md/panel:mt-0 @md/panel:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function PanelContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="panel-content"
      className={cn(
        "min-w-0 flex-1 rounded-[calc(var(--radius-2xl)-4px)] border border-transparent bg-card text-card-foreground shadow-card",
        className,
      )}
      {...props}
    />
  );
}

function PanelFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="panel-footer"
      className={cn(
        "flex min-w-0 items-center gap-2 px-4 pt-1.5 pb-0.5",
        "has-[>[data-slot=button]:only-child]:px-0 has-[>[data-slot=button]:only-child]:pt-1 has-[>[data-slot=button]:only-child]:pb-0",
        className,
      )}
      {...props}
    />
  );
}

export {
  Panel,
  PanelHeader,
  PanelTitle,
  PanelDescription,
  PanelAction,
  PanelContent,
  PanelFooter,
};
