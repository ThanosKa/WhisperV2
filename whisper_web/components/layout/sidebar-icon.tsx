"use client";

import Image from "next/image";
import { createElement } from "react";
import { type LucideIcon } from "lucide-react";

export function SidebarIcon({
  icon,
  alt,
  className = "h-[18px] w-[18px] transition-transform duration-200",
}: {
  icon: LucideIcon | string;
  alt: string;
  className?: string | undefined;
}) {
  if (typeof icon !== "string") {
    return createElement(icon, { className, "aria-hidden": true });
  }

  return (
    <Image
      src={icon}
      alt={alt}
      width={18}
      height={18}
      className={className}
      loading="lazy"
    />
  );
}
