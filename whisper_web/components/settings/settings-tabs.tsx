"use client";

import Link from "next/link";
import { ShieldCheck, User, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";

import { normalizePathname } from "@/lib/path";
import { cn } from "@whisper/ui/lib/cn";

type SettingsTab = {
  id: string;
  name: string;
  heading: string;
  href: string;
  icon: LucideIcon;
  ariaLabel: string;
  matchStrategy?: "exact" | "startsWith";
};

const withTrailingSlash = (href: string) =>
  href.endsWith("/") ? href : `${href}/`;

export const SETTINGS_TABS: SettingsTab[] = [
  {
    id: "profile",
    name: "Personal Profile",
    heading: "Personal Settings",
    href: "/settings",
    icon: User,
    ariaLabel: "Personal profile settings",
    matchStrategy: "exact",
  },
  {
    id: "privacy",
    name: "Data & Privacy",
    heading: "Data & Privacy",
    href: "/settings/privacy",
    icon: ShieldCheck,
    ariaLabel: "Data and privacy settings",
  },
];

export function activeSettingsTab(pathname: string): SettingsTab | undefined {
  const path = normalizePathname(pathname);
  return SETTINGS_TABS.find((tab) => {
    const href = normalizePathname(tab.href);
    if (path === href) return true;
    return tab.matchStrategy !== "exact" && path.startsWith(`${href}/`);
  });
}

export function SettingsTabs({ className }: { className?: string }) {
  const active = activeSettingsTab(usePathname());

  return (
    <nav
      aria-label="Settings"
      className={cn(
        "flex items-center gap-1 border-b border-border",
        className,
      )}
    >
      {SETTINGS_TABS.map((tab) => {
        const isActive = tab === active;

        return (
          <Link
            key={tab.id}
            href={withTrailingSlash(tab.href)}
            className={cn(
              "relative inline-flex h-9 shrink-0 items-center rounded-lg px-2 text-body font-medium whitespace-nowrap text-muted-foreground transition-[color] hover:text-foreground",
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
              "after:pointer-events-none after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary after:opacity-0 after:transition-opacity",
              isActive && "text-foreground after:opacity-100",
            )}
            aria-current={isActive ? "page" : undefined}
          >
            {tab.name}
          </Link>
        );
      })}
    </nav>
  );
}
