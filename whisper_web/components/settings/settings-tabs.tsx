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
    <nav className={cn("flex space-x-10", className)}>
      {SETTINGS_TABS.map((tab) => {
        const isActive = tab === active;

        return (
          <Link
            key={tab.id}
            href={withTrailingSlash(tab.href)}
            className={cn(
              "pb-4 px-2 border-b-2 font-medium text-sm transition-colors",
              isActive
                ? "border-ink text-ink"
                : "border-transparent text-ink-subtle hover:text-ink-secondary hover:border-line-strong",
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
