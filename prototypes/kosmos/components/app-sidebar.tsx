"use client";

import {
  Activity,
  ChartNoAxesColumn,
  CircleDollarSign,
  CircleHelp,
  FolderKanban,
  Handshake,
  Layers,
  LayoutDashboard,
  LogOut,
  Milestone,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import * as React from "react";
import { cn } from "@proto/lib/cn";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  type DropdownMenu,
} from "@proto/ui/dropdown-menu";
import { Kbd, KbdGroup } from "@proto/ui/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSubmenu,
  SidebarSubmenuButton,
  SidebarSubmenuContent,
  SidebarSubmenuItem,
  SidebarSubmenuTrigger,
  SidebarUserMenu,
  SidebarWorkspaceSwitcher,
  type SidebarProps,
  type SidebarUser,
  type SidebarWorkspace,
} from "@proto/ui/sidebar";

type NavSubItem = { id: string; label: string; href: string };
type NavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  badgeLabel?: string;
} & (
  | { href: string; items?: undefined }
  | { href?: undefined; items: NavSubItem[] }
);

const sampleNavMain: NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    href: "#overview",
    icon: LayoutDashboard,
  },
  {
    id: "analytics",
    label: "Analytics",
    href: "#analytics",
    icon: ChartNoAxesColumn,
  },
  { id: "sales", label: "Sales", href: "#sales", icon: Handshake },
  { id: "projects", label: "Projects", href: "#projects", icon: FolderKanban },
  {
    id: "events-menu",
    label: "Events",
    icon: Activity,
    items: [
      { id: "events", label: "Live events", href: "#events" },
      { id: "funnels", label: "Funnels", href: "#funnels" },
      { id: "alerts", label: "Alerts", href: "#alerts" },
    ],
  },
  { id: "users", label: "Users", href: "#users", icon: Users },
  { id: "revenue", label: "Revenue", href: "#revenue", icon: CircleDollarSign },
  { id: "roadmap", label: "Roadmap", href: "#roadmap", icon: Milestone },
];

const sampleNavViews: NavItem[] = [
  { id: "view-scale", label: "Scale plan", href: "#view-scale", icon: Layers },
  {
    id: "view-trials",
    label: "Trials",
    href: "#view-trials",
    icon: Layers,
    badge: 2,
    badgeLabel: "projects",
  },
];

const sampleNavFooter: NavItem[] = [
  { id: "help", label: "Help and feedback", href: "#help", icon: CircleHelp },
  { id: "settings", label: "Settings", href: "#settings", icon: Settings },
];

// oxlint-disable-next-line nextjs/no-img-element -- registry code works in any React app, so it cannot import next/image
const workspaceLogo = (id: string) => <img src={`/logos/${id}.svg`} alt="" />;

const sampleWorkspaces: SidebarWorkspace[] = [
  {
    id: "acme",
    name: "Acme",
    description: "Scale plan",
    logo: workspaceLogo("acme"),
  },
  {
    id: "acme-staging",
    name: "Acme Staging",
    description: "Free plan",
    logo: workspaceLogo("acme-staging"),
  },
];

const sampleUser: SidebarUser = {
  name: "Lena Park",
  email: "lena@acme.example",
  initials: "LP",
  avatar: "/avatars/lena.jpg",
};

type MenuProps = Omit<React.ComponentProps<typeof DropdownMenu>, "children">;

type AppSidebarAction = "add-workspace" | "profile" | "preferences" | "log-out";

const subscribeNever = () => () => {};

function useIsMac() {
  return React.useSyncExternalStore(
    subscribeNever,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => true,
  );
}

type AppSidebarContentProps = {
  /** Names the navigation landmark. Give each sidebar on a page its own, so a screen reader can tell them apart. */
  navLabel?: string;
  /** The level of the saved views heading; pass a deeper one when the sidebar sits under a page's own `h2`. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** The main pages, at the top. An item with `items` opens a submenu. */
  navMain?: NavItem[];
  /** The saved views, under their own heading. */
  navViews?: NavItem[];
  /** The links above the user menu, such as help and settings. */
  navFooter?: NavItem[];
  /** The `id` of the current page; its item is highlighted and marked `aria-current="page"`. */
  activeItem?: string;
  /** Called when an item is clicked, with its `id`. Call `event.preventDefault()` to route in place. */
  onNavigate?: (id: string, event: React.MouseEvent<HTMLElement>) => void;
  /** Called by the search button, usually to open a command menu. */
  onSearch?: () => void;
  /**
   * Shows ⌘K (Ctrl+K on Windows and Linux) on the search button and announces it. Turn it on only when
   * your app binds that shortcut to the same search, as `CommandMenu` does with `hotkey`.
   */
  searchShortcut?: boolean;
  /** The workspaces in the switcher. With none, the switcher is hidden. */
  workspaces?: SidebarWorkspace[];
  /** The `id` of the workspace shown in the switcher. Use with `onWorkspaceChange`, or leave it out and pass `defaultWorkspace`. */
  workspace?: string;
  /** The workspace shown at first, when the switcher keeps its own state. Defaults to the first one. */
  defaultWorkspace?: string;
  onWorkspaceChange?: (id: string) => void;
  user?: SidebarUser;
  /** Runs an action from the workspace or user menu. Those items, and the user menu, show only when this is passed. */
  onAction?: (action: AppSidebarAction) => void;
  /** Props for the workspace menu, such as `open` and `onOpenChange`. */
  workspaceMenu?: MenuProps;
  /** Props for the user menu, such as `open` and `onOpenChange`. */
  userMenu?: MenuProps;
};

const hiddenInIconMode =
  "transition-[opacity] group-data-[collapsible=icon]/sidebar:opacity-0 motion-safe:group-data-[state=expanded]/sidebar:delay-(--transition-duration-fast) group-data-snapping/sidebar-wrapper:transition-none group-data-snapping/sidebar-wrapper:delay-0";

function Count({ badge, badgeLabel }: Pick<NavItem, "badge" | "badgeLabel">) {
  if (!badge) return null;
  return (
    <SidebarMenuBadge>
      {badge.toLocaleString("en-US")}
      {badgeLabel ? <span className="sr-only"> {badgeLabel}</span> : null}
    </SidebarMenuBadge>
  );
}

function NavGroup({
  items,
  activeItem,
  onNavigate,
}: {
  items: NavItem[];
  activeItem?: string;
  onNavigate?: AppSidebarContentProps["onNavigate"];
}) {
  return (
    <SidebarMenu>
      {items.map(
        ({ id, label, href, icon: Icon, badge, badgeLabel, items: pages }) => {
          if (pages?.length) {
            const holdsActive = pages.some((page) => page.id === activeItem);
            return (
              <SidebarMenuItem key={id}>
                <SidebarSubmenu label={label} defaultOpen={holdsActive}>
                  <SidebarSubmenuTrigger isActive={holdsActive}>
                    <Icon aria-hidden />
                    <span>{label}</span>
                    <Count badge={badge} badgeLabel={badgeLabel} />
                  </SidebarSubmenuTrigger>
                  <SidebarSubmenuContent>
                    {pages.map((page) => (
                      <SidebarSubmenuItem key={page.id}>
                        <SidebarSubmenuButton
                          href={page.href}
                          isActive={page.id === activeItem}
                          onClick={(event) => onNavigate?.(page.id, event)}
                        >
                          <span>{page.label}</span>
                        </SidebarSubmenuButton>
                      </SidebarSubmenuItem>
                    ))}
                  </SidebarSubmenuContent>
                </SidebarSubmenu>
              </SidebarMenuItem>
            );
          }
          return (
            <SidebarMenuItem key={id}>
              <SidebarMenuButton
                href={href}
                isActive={id === activeItem}
                tooltip={label}
                onClick={(event: React.MouseEvent<HTMLElement>) =>
                  onNavigate?.(id, event)
                }
              >
                <Icon aria-hidden />
                <span>{label}</span>
                <Count badge={badge} badgeLabel={badgeLabel} />
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        },
      )}
    </SidebarMenu>
  );
}

function AppSidebarContent({
  navLabel = "Main",
  headingLevel = 2,
  navMain = sampleNavMain,
  navViews = sampleNavViews,
  navFooter = sampleNavFooter,
  activeItem = "projects",
  onNavigate,
  onSearch,
  searchShortcut = false,
  workspaces = sampleWorkspaces,
  workspace,
  defaultWorkspace,
  onWorkspaceChange,
  user = sampleUser,
  onAction,
  workspaceMenu,
  userMenu,
}: AppSidebarContentProps) {
  const isMac = useIsMac();
  const Heading = `h${headingLevel}` as const;

  return (
    <>
      <SidebarHeader>
        <SidebarWorkspaceSwitcher
          workspaces={workspaces}
          value={workspace}
          defaultValue={defaultWorkspace}
          onValueChange={onWorkspaceChange}
          {...workspaceMenu}
        >
          {onAction ? (
            <DropdownMenuItem onClick={() => onAction("add-workspace")}>
              <Plus />
              Add workspace
            </DropdownMenuItem>
          ) : null}
        </SidebarWorkspaceSwitcher>
        {onSearch ? (
          <SidebarMenuButton
            tooltip="Search"
            className={cn(
              "bg-secondary font-normal shadow-control hover:not-data-disabled:bg-muted hover:not-data-disabled:text-muted-foreground",
              "transition-[background-color,color,box-shadow,scale] motion-safe:not-disabled:not-data-disabled:active:scale-96",
            )}
            aria-keyshortcuts={
              searchShortcut ? (isMac ? "Meta+K" : "Control+K") : undefined
            }
            onClick={onSearch}
          >
            <Search aria-hidden />
            <span className="flex-1 text-start">Search…</span>
            {searchShortcut ? (
              <KbdGroup aria-hidden className={hiddenInIconMode}>
                <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
                <Kbd>K</Kbd>
              </KbdGroup>
            ) : null}
          </SidebarMenuButton>
        ) : null}
      </SidebarHeader>

      <SidebarContent render={<nav aria-label={navLabel} />}>
        <SidebarGroup>
          <NavGroup
            items={navMain}
            activeItem={activeItem}
            onNavigate={onNavigate}
          />
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel render={<Heading />}>
            Saved views
          </SidebarGroupLabel>
          <NavGroup
            items={navViews}
            activeItem={activeItem}
            onNavigate={onNavigate}
          />
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <NavGroup
          items={navFooter}
          activeItem={activeItem}
          onNavigate={onNavigate}
        />
        <SidebarUserMenu user={user} {...userMenu}>
          {onAction ? (
            <>
              <DropdownMenuItem onClick={() => onAction("profile")}>
                <UserRound />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction("preferences")}>
                <SlidersHorizontal />
                Preferences
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onAction("log-out")}>
                <LogOut />
                Log out
              </DropdownMenuItem>
            </>
          ) : null}
        </SidebarUserMenu>
      </SidebarFooter>
    </>
  );
}

type AppSidebarProps = SidebarProps & AppSidebarContentProps;

function AppSidebar({
  navLabel,
  headingLevel,
  navMain,
  navViews,
  navFooter,
  activeItem,
  onNavigate,
  onSearch,
  searchShortcut,
  workspaces,
  workspace,
  defaultWorkspace,
  onWorkspaceChange,
  user,
  onAction,
  workspaceMenu,
  userMenu,
  label = "Main navigation",
  collapsible = "icon",
  ...props
}: AppSidebarProps) {
  return (
    <Sidebar label={label} collapsible={collapsible} {...props}>
      <AppSidebarContent
        navLabel={navLabel}
        headingLevel={headingLevel}
        navMain={navMain}
        navViews={navViews}
        navFooter={navFooter}
        activeItem={activeItem}
        onNavigate={onNavigate}
        onSearch={onSearch}
        searchShortcut={searchShortcut}
        workspaces={workspaces}
        workspace={workspace}
        defaultWorkspace={defaultWorkspace}
        onWorkspaceChange={onWorkspaceChange}
        user={user}
        onAction={onAction}
        workspaceMenu={workspaceMenu}
        userMenu={userMenu}
      />
    </Sidebar>
  );
}

export {
  AppSidebar,
  AppSidebarContent,
  type AppSidebarAction,
  type AppSidebarProps,
  type AppSidebarContentProps,
  type NavItem as AppSidebarNavItem,
  type NavSubItem as AppSidebarNavSubItem,
};
