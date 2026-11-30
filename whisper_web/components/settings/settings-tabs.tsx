"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { normalizePathname } from "@/lib/path";
import { cn } from "@/lib/utils";

export type MatchStrategy = "exact" | "startsWith";

type SettingsTab = {
  id: string;
  name: string;
  href: string;
  matchStrategy?: MatchStrategy;
};

const withTrailingSlash = (href: string) =>
  href.endsWith("/") ? href : `${href}/`;

export const SETTINGS_TABS: SettingsTab[] = [
  {
    id: "profile",
    name: "Personal Profile",
    href: "/settings",
    matchStrategy: "exact",
  },
  { id: "privacy", name: "Data & Privacy", href: "/settings/privacy" },
];

export function SettingsTabs({ className }: { className?: string }) {
  const pathname = usePathname();
  const normalizedPath = normalizePathname(pathname);

  return (
    <nav className={cn("flex space-x-10", className)}>
      {SETTINGS_TABS.map((tab) => {
        const normalizedHref = normalizePathname(tab.href);
        const shouldMatch = tab.matchStrategy === "exact";
        const matchesExact = normalizedPath === normalizedHref;
        const matchesNested =
          !shouldMatch && normalizedPath.startsWith(`${normalizedHref}/`);
        const isActive = matchesExact || matchesNested;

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
