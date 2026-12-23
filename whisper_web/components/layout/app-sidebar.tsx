"use client";

import { useState, useSyncExternalStore, type MouseEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BookOpen, Search, Settings } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import {
  activeSettingsTab,
  SETTINGS_TABS,
} from "@/components/settings/settings-tabs";
import { normalizePathname, withTrailingSlash } from "@/lib/path";
import { useSignIn } from "@/lib/signed-in-user";
import { Avatar, AvatarFallback } from "@whisper/ui/components/avatar";
import { Kbd, KbdGroup } from "@whisper/ui/components/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSubmenu,
  SidebarSubmenuButton,
  SidebarSubmenuContent,
  SidebarSubmenuItem,
  SidebarSubmenuTrigger,
} from "@whisper/ui/components/sidebar";
import { cn } from "@whisper/ui/lib/cn";

const PAGES = [
  { href: "/activity", label: "My Activity", icon: Activity },
  { href: "/personalize", label: "Personalize", icon: BookOpen },
] as const;

const hiddenInIconMode =
  "transition-[opacity] group-data-[collapsible=icon]/sidebar:opacity-0 motion-safe:group-data-[state=expanded]/sidebar:delay-(--transition-duration-fast) group-data-snapping/sidebar-wrapper:transition-none group-data-snapping/sidebar-wrapper:delay-0";

const subscribeNever = () => () => {};

function useIsMac() {
  return useSyncExternalStore(
    subscribeNever,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => true,
  );
}

const isWithin = ({ path, href }: { path: string; href: string }) =>
  path === href || path.startsWith(`${href}/`);

const isPlainClick = (event: MouseEvent<HTMLElement>) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

export function AppSidebar({ onSearch }: { onSearch: () => void }) {
  const path = normalizePathname(usePathname());
  const router = useRouter();
  const isMac = useIsMac();
  const { state: signIn } = useSignIn();
  const onSettings = isWithin({ path, href: "/settings" });
  const [settingsOpen, setSettingsOpen] = useState(onSettings);
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    if (onSettings) setSettingsOpen(true);
  }

  const goTo = (href: string) => (event: MouseEvent<HTMLElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    router.push(href);
  };

  const activeTab = activeSettingsTab(path);
  const settingsItems = [
    ...SETTINGS_TABS.map((tab) => ({
      id: tab.id,
      label: tab.name,
      href: tab.href,
      isActive: tab === activeTab,
    })),
    ...(signIn.kind === "signedIn"
      ? []
      : [{ id: "login", label: "Login", href: "/login", isActive: false }]),
  ];

  const user =
    signIn.kind === "checking"
      ? { name: "Loading...", email: undefined }
      : signIn.kind === "signedIn"
        ? {
            name: signIn.user.display_name || "Guest",
            email: signIn.user.email || undefined,
          }
        : { name: "Guest", email: undefined };
  const userHref = signIn.kind === "signedIn" ? "/settings" : "/login";

  return (
    <Sidebar label="Whisper">
      <SidebarHeader>
        <div className="flex h-10 min-w-0 items-center gap-2.5 px-1.5 text-body text-sidebar-foreground group-data-[collapsible=icon]/sidebar:px-1">
          <span
            aria-hidden
            className="flex size-6 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground"
          >
            <BrandMark className="size-3.5" />
          </span>
          <span className={cn("truncate font-medium", hiddenInIconMode)}>
            Whisper
          </span>
        </div>
        <SidebarMenuButton
          tooltip="Search"
          className={cn(
            "bg-secondary font-normal shadow-control hover:not-data-disabled:bg-muted hover:not-data-disabled:text-muted-foreground",
            "transition-[background-color,color,box-shadow,scale] motion-safe:not-disabled:not-data-disabled:active:scale-96",
          )}
          aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
          onClick={onSearch}
        >
          <Search aria-hidden />
          <span className="flex-1 text-start">Search…</span>
          <KbdGroup aria-hidden className={hiddenInIconMode}>
            <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </SidebarMenuButton>
      </SidebarHeader>

      <SidebarContent render={<nav aria-label="Main" />}>
        <SidebarGroup>
          <SidebarMenu>
            {PAGES.map(({ href, label, icon: Icon }) => (
              <SidebarMenuItem key={href}>
                <SidebarMenuButton
                  href={withTrailingSlash(href)}
                  isActive={isWithin({ path, href })}
                  tooltip={label}
                  onClick={goTo(href)}
                >
                  <Icon aria-hidden />
                  <span>{label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
            <SidebarMenuItem>
              <SidebarSubmenu
                label="Settings"
                open={settingsOpen}
                onOpenChange={setSettingsOpen}
              >
                <SidebarSubmenuTrigger isActive={activeTab !== undefined}>
                  <Settings aria-hidden />
                  <span>Settings</span>
                </SidebarSubmenuTrigger>
                <SidebarSubmenuContent>
                  {settingsItems.map((item) => (
                    <SidebarSubmenuItem key={item.id}>
                      <SidebarSubmenuButton
                        href={withTrailingSlash(item.href)}
                        isActive={item.isActive}
                        onClick={goTo(item.href)}
                      >
                        <span>{item.label}</span>
                      </SidebarSubmenuButton>
                    </SidebarSubmenuItem>
                  ))}
                </SidebarSubmenuContent>
              </SidebarSubmenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              href={withTrailingSlash(userHref)}
              tooltip={user.name}
              className="h-10 gap-2.5 px-1.5 text-sidebar-foreground group-data-[collapsible=icon]/sidebar:px-1"
              onClick={goTo(userHref)}
            >
              <Avatar
                size="sm"
                aria-hidden
                className="bg-secondary shadow-control"
              >
                <AvatarFallback>
                  {user.name.trim().charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="flex min-w-0 flex-1 flex-col text-start">
                <span className="truncate font-medium">{user.name}</span>
                {user.email ? (
                  <span className="truncate text-caption text-muted-foreground">
                    {user.email}
                  </span>
                ) : null}
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
