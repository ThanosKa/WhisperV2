"use client";

import { type LucideIcon } from "lucide-react";

export function SidebarIcon({
  icon: Icon,
  className = "size-[18px] text-sidebar-foreground transition-transform duration-200",
}: {
  icon: LucideIcon;
  className?: string;
}) {
  return <Icon aria-hidden="true" strokeWidth={1.5} className={className} />;
}
