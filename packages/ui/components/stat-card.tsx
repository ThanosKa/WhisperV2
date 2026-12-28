"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import * as React from "react";
import { cn } from "@whisper/ui/lib/cn";
import { Skeleton } from "@whisper/ui/components/skeleton";

const StatCardLoading = React.createContext(false);

type StatCardProps = useRender.ComponentProps<"div"> & {
  loading?: boolean;
};

function StatCard({
  className,
  loading = false,
  render,
  ...props
}: StatCardProps) {
  const element = useRender({
    defaultTagName: "div",
    render,
    props: mergeProps<"div">(
      {
        className: cn(
          "flex min-w-0 flex-col gap-1 rounded-2xl border border-transparent bg-card p-4 text-card-foreground shadow-card",
          className,
        ),
        "aria-busy": loading || undefined,
      },
      props,
    ),
    state: { slot: "stat-card" },
  });
  return (
    <StatCardLoading.Provider value={loading}>
      {element}
    </StatCardLoading.Provider>
  );
}

function StatCardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="stat-card-header"
      className={cn(
        "group/stat-card-header mb-3 grid min-w-0 grid-cols-[minmax(0,1fr)] items-center gap-x-2.5",
        "has-data-[slot=stat-card-icon]:grid-cols-[auto_minmax(0,1fr)]",
        className,
      )}
      {...props}
    />
  );
}

function StatCardIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="stat-card-icon"
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg border border-transparent bg-secondary text-muted-foreground shadow-control",
        "[&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
        "group-has-data-[slot=stat-card-eyebrow]/stat-card-header:row-span-2 group-has-data-[slot=stat-card-eyebrow]/stat-card-header:mt-0.5 group-has-data-[slot=stat-card-eyebrow]/stat-card-header:self-start",
        className,
      )}
      {...props}
    />
  );
}

function StatCardEyebrow({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="stat-card-eyebrow"
      className={cn(
        "block text-caption text-pretty wrap-break-word text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function StatCardLabel({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="stat-card-label"
      className={cn(
        "block min-w-0 text-body font-medium text-pretty wrap-break-word text-muted-foreground",
        "in-data-[slot=stat-card-header]:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function StatCardValue({ className, ...props }: React.ComponentProps<"span">) {
  const loading = React.useContext(StatCardLoading);
  if (loading)
    return (
      <Skeleton
        data-slot="stat-card-value"
        className={cn("my-1 h-8 w-24 max-w-full", className)}
      />
    );
  return (
    <span
      data-slot="stat-card-value"
      className={cn(
        "block shrink-0 text-display text-foreground tabular-nums @max-[11rem]/stat-card-content:text-title",
        className,
      )}
      {...props}
    />
  );
}

function StatCardDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="stat-card-description"
      className={cn(
        "text-small wrap-break-word text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function StatCardContent({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="stat-card-content"
      className={cn("@container/stat-card-content min-w-0", className)}
      {...props}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-x-3 gap-y-1">
        {children}
      </div>
    </div>
  );
}

export {
  StatCard,
  StatCardHeader,
  StatCardIcon,
  StatCardEyebrow,
  StatCardLabel,
  StatCardValue,
  StatCardDescription,
  StatCardContent,
  type StatCardProps,
};
