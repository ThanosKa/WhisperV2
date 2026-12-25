"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { SearchMenu } from "@/components/layout/search-menu";
import { AppToaster } from "@/components/shared/app-toaster";
import { activeSettingsTab } from "@/components/settings/settings-tabs";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { normalizePathname, withTrailingSlash } from "@/lib/path";
import { SignInProvider, SignedInOnly } from "@/lib/signed-in-user";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@whisper/ui/components/sidebar";

type Crumb = { label: string; href: string };

const crumbsFor = (path: string): Crumb[] => {
  if (path.startsWith("/activity")) {
    const activity = { label: "My Activity", href: "/activity" };
    return path === "/activity/details"
      ? [activity, { label: "Session", href: path }]
      : [activity];
  }
  if (path.startsWith("/personalize")) {
    return [{ label: "Personalize", href: "/personalize" }];
  }
  if (path.startsWith("/settings")) {
    const tab = activeSettingsTab(path);
    const settings = { label: "Settings", href: "/settings" };
    return tab ? [settings, { label: tab.name, href: tab.href }] : [settings];
  }
  return [];
};

function Breadcrumb({ path }: { path: string }) {
  const crumbs = crumbsFor(path);
  if (crumbs.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-body">
        {crumbs.map((crumb, index) =>
          index === crumbs.length - 1 ? (
            <li key={crumb.href} className="min-w-0">
              <span
                aria-current="page"
                className="block truncate font-medium text-foreground"
              >
                {crumb.label}
              </span>
            </li>
          ) : (
            <li key={crumb.href} className="flex items-center gap-1.5">
              <Link
                href={withTrailingSlash(crumb.href)}
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                {crumb.label}
              </Link>
              <span aria-hidden className="text-muted-foreground">
                /
              </span>
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

function SearchShortcut({ onPress }: { onPress: () => void }) {
  useMountEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        onPress();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });
  return null;
}

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const path = normalizePathname(usePathname());
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  if (path === "/login") {
    return (
      <SignInProvider>
        <main className="h-svh overflow-y-auto bg-background">{children}</main>
        <AppToaster />
      </SignInProvider>
    );
  }

  return (
    <SignInProvider>
      <SidebarProvider
        collapsible="icon"
        storageKey={false}
        className="h-svh min-h-0"
      >
        <AppSidebar onSearch={() => setIsSearchOpen(true)} />
        <SidebarInset className="min-h-0">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
            <SidebarTrigger />
            <Breadcrumb path={path} />
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SignedInOnly>{children}</SignedInOnly>
          </div>
        </SidebarInset>
        <SearchMenu open={isSearchOpen} onOpenChange={setIsSearchOpen} />
        <SearchShortcut onPress={() => setIsSearchOpen(true)} />
      </SidebarProvider>
      <AppToaster />
    </SignInProvider>
  );
}
