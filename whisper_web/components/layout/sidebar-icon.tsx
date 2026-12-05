"use client";

import Image from "next/image";

export function SidebarIcon({
  icon,
  alt,
  className = "h-[18px] w-[18px] transition-transform duration-200",
}: {
  icon: string;
  alt: string;
  className?: string | undefined;
}) {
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
