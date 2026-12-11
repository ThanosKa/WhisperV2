"use client";

import {
  CircleCheck,
  CircleDashed,
  CirclePause,
  CircleSlash,
  CircleX,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
import type * as React from "react";
import { useMounted } from "@/app/prototypes/kosmos/_kosmos/hooks/use-mounted";
import {
  Badge,
  type BadgeProps,
} from "@/app/prototypes/kosmos/_kosmos/ui/badge";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";

type Status = "pending" | "running" | "waiting" | "done" | "error" | "skipped";

const running = "motion-safe:animate-spin motion-reduce:animate-pulse";

const statusMark: Record<Status, { icon: LucideIcon; className: string }> = {
  pending: { icon: CircleDashed, className: "text-muted-foreground" },
  running: { icon: LoaderCircle, className: cn("text-foreground", running) },
  waiting: { icon: CirclePause, className: "text-warning" },
  done: { icon: CircleCheck, className: "text-success" },
  error: { icon: CircleX, className: "text-destructive" },
  skipped: { icon: CircleSlash, className: "text-muted-foreground" },
};

type StatusIconProps = {
  status: Status;
  /** Names the status for screen readers (“Done”). Leave it out when text beside the icon already says it. */
  label?: string;
  className?: string;
};

function StatusIcon({ status, label, className }: StatusIconProps) {
  const { icon: Icon, className: tone } = statusMark[status];
  const mounted = useMounted();
  return (
    <Icon
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      data-status={status}
      className={cn(
        "size-4 shrink-0 transition-[opacity,scale,filter] duration-slow",
        mounted &&
          "starting:opacity-0 motion-safe:starting:scale-25 motion-safe:starting:blur-xs",
        tone,
        className,
      )}
    />
  );
}

const statusDot: Record<Status, string> = {
  pending: "bg-tint-gray-dot",
  running: "bg-tint-blue-dot animate-pulse",
  waiting: "bg-tint-amber-dot",
  done: "bg-tint-green-dot",
  error: "bg-tint-red-dot",
  skipped: "bg-tint-gray-dot",
};

type StatusDotProps = React.ComponentProps<"span"> & { status: Status };

function StatusDot({ status, children, className, ...props }: StatusDotProps) {
  return (
    <span
      data-slot="status-dot"
      data-status={status}
      className={cn(
        "inline-flex max-w-full min-w-0 items-center gap-2",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn("size-1.5 shrink-0 rounded-full", statusDot[status])}
      />
      <span
        title={typeof children === "string" ? children : undefined}
        className="min-w-0 truncate"
      >
        {children}
      </span>
    </span>
  );
}

const statusBadge: Record<Status, BadgeProps["variant"]> = {
  pending: "secondary",
  running: "secondary",
  waiting: "warning",
  done: "success",
  error: "destructive",
  skipped: "secondary",
};

type StatusBadgeProps = Omit<BadgeProps, "variant"> & { status: Status };

function StatusBadge({
  status,
  children,
  className,
  ...props
}: StatusBadgeProps) {
  const Icon =
    status === "pending" || status === "running" || status === "skipped"
      ? statusMark[status].icon
      : null;
  return (
    <Badge
      variant={statusBadge[status]}
      data-status={status}
      className={cn("shrink-0", className)}
      {...props}
    >
      {Icon ? (
        <Icon
          aria-hidden
          className={cn(
            "text-muted-foreground",
            status === "running" && cn("text-foreground", running),
          )}
        />
      ) : null}
      <span
        title={typeof children === "string" ? children : undefined}
        className="min-w-0 truncate"
      >
        {children}
      </span>
    </Badge>
  );
}

export {
  StatusIcon,
  StatusDot,
  StatusBadge,
  type Status,
  type StatusIconProps,
  type StatusDotProps,
  type StatusBadgeProps,
};
