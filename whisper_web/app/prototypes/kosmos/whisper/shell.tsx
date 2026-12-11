"use client";

import {
  Activity,
  BookOpen,
  FileText,
  MessageSquare,
  Mic,
  Settings,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import * as React from "react";
import {
  AppSidebar,
  type AppSidebarAction,
  type AppSidebarNavItem,
} from "../_kosmos/components/app-sidebar";
import {
  CommandMenu,
  type CommandMenuGroup,
} from "../_kosmos/components/command-menu";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "../_kosmos/ui/sidebar";
import { toast } from "sonner";
import { Toaster } from "../_kosmos/ui/sonner";
import { ActivityScreen } from "../screens/activity";
import { PersonalizeScreen } from "../screens/personalize";
import { SessionScreen } from "../screens/session";
import { SettingsScreen } from "../screens/settings";
import { profile } from "./data";
import { formatStarted, kindLabel } from "./format";
import { useWhisper, type Route } from "./store";

const kindIcon = { meeting: Mic, question: MessageSquare } as const;

function activeItemOf(route: Route, recentIds: string[]) {
  switch (route.screen) {
    case "activity":
      return "activity";
    case "session":
      return recentIds.includes(route.id) ? `session:${route.id}` : "activity";
    case "personalize":
      return "personalize";
    case "settings":
      return `settings-${route.tab}`;
  }
}

function routeOf(id: string): Route | null {
  if (id === "activity") return { screen: "activity" };
  if (id === "personalize") return { screen: "personalize" };
  if (id === "settings-profile") return { screen: "settings", tab: "profile" };
  if (id === "settings-privacy") return { screen: "settings", tab: "privacy" };
  if (id.startsWith("session:"))
    return { screen: "session", id: id.slice("session:".length) };
  return null;
}

function Breadcrumb() {
  const { route, state, navigate } = useWhisper();
  const crumbs: { label: string; route?: Route }[] = [];
  if (route.screen === "activity") crumbs.push({ label: "My Activity" });
  if (route.screen === "session") {
    crumbs.push({ label: "My Activity", route: { screen: "activity" } });
    crumbs.push({
      label: state.sessions.find((s) => s.id === route.id)?.title ?? "Session",
    });
  }
  if (route.screen === "personalize") crumbs.push({ label: "Personalize" });
  if (route.screen === "settings") {
    crumbs.push({ label: "Settings" });
    crumbs.push({
      label: route.tab === "profile" ? "Personal Profile" : "Data & Privacy",
    });
  }
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1.5 text-body">
        {crumbs.map((crumb, i) => (
          <li key={crumb.label} className="flex min-w-0 items-center gap-1.5">
            {i > 0 ? (
              <span aria-hidden className="text-muted-foreground">
                /
              </span>
            ) : null}
            {crumb.route ? (
              <button
                type="button"
                className="truncate text-muted-foreground transition-colors hover:text-foreground"
                onClick={() => crumb.route && navigate(crumb.route)}
              >
                {crumb.label}
              </button>
            ) : (
              <span
                aria-current={i === crumbs.length - 1 ? "page" : undefined}
                className="truncate font-medium text-foreground"
              >
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Screen() {
  const { route } = useWhisper();
  switch (route.screen) {
    case "activity":
      return <ActivityScreen />;
    case "session":
      return <SessionScreen id={route.id} />;
    case "personalize":
      return <PersonalizeScreen />;
    case "settings":
      return <SettingsScreen tab={route.tab} />;
  }
}

export function Shell() {
  const { state, route, navigate } = useWhisper();
  const [searchOpen, setSearchOpen] = React.useState(false);

  const recent = state.sessions.slice(0, 3);
  const navMain: AppSidebarNavItem[] = [
    {
      id: "activity",
      label: "My Activity",
      href: "?screen=activity",
      icon: Activity,
    },
    {
      id: "personalize",
      label: "Personalize",
      href: "?screen=personalize",
      icon: BookOpen,
    },
    {
      id: "settings",
      label: "Settings",
      icon: Settings,
      items: [
        {
          id: "settings-profile",
          label: "Personal Profile",
          href: "?screen=settings&tab=profile",
        },
        {
          id: "settings-privacy",
          label: "Data & Privacy",
          href: "?screen=settings&tab=privacy",
        },
      ],
    },
  ];
  const navViews: AppSidebarNavItem[] = recent.map((s) => ({
    id: `session:${s.id}`,
    label: s.title,
    href: `?screen=session&id=${s.id}`,
    icon: kindIcon[s.kind],
  }));

  const searchGroups: CommandMenuGroup[] = [
    {
      value: "Sessions",
      items: state.sessions.map((s) => ({
        value: `session:${s.id}`,
        label: s.title,
        hint: `${kindLabel[s.kind]} · ${formatStarted(s.startedAt)}`,
        icon: kindIcon[s.kind],
      })),
    },
    {
      value: "Pages",
      items: [
        { value: "activity", label: "My Activity", icon: Activity },
        { value: "personalize", label: "Personalize", icon: BookOpen },
        {
          value: "settings-profile",
          label: "Personal Profile",
          icon: UserRound,
        },
        {
          value: "settings-privacy",
          label: "Data & Privacy",
          icon: ShieldCheck,
        },
        { value: "privacy-policy", label: "Privacy Policy", icon: FileText },
      ],
    },
  ];

  const onAction = (action: AppSidebarAction) => {
    if (action === "profile") navigate({ screen: "settings", tab: "profile" });
    else if (action === "preferences") navigate({ screen: "personalize" });
    else if (action === "log-out")
      toast("Signed out", {
        description: "Prototype only: nothing was signed out.",
      });
    else toast("Whisper has one workspace per account.");
  };

  return (
    <SidebarProvider className="h-svh min-h-0" storageKey={false}>
      <AppSidebar
        navLabel="Whisper"
        navMain={navMain}
        navViews={navViews}
        viewsLabel="Recent"
        navFooter={[]}
        activeItem={activeItemOf(
          route,
          recent.map((s) => s.id),
        )}
        onNavigate={(id, event) => {
          const next = routeOf(id);
          if (!next) return;
          event.preventDefault();
          navigate(next);
        }}
        onSearch={() => setSearchOpen(true)}
        searchShortcut
        workspaces={[
          {
            id: "whisper",
            name: "Whisper",
            description: `${profile.plan} plan`,
          },
        ]}
        user={{
          name: state.displayName,
          email: profile.email,
          initials: initialsOf(state.displayName),
        }}
        onAction={onAction}
      />
      <SidebarInset className="min-h-0">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border ps-3 pe-24">
          <SidebarTrigger />
          <Breadcrumb />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Screen />
        </div>
      </SidebarInset>
      <CommandMenu
        groups={searchGroups}
        pages={{}}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        trigger={null}
        onRun={(value) => {
          setSearchOpen(false);
          if (value === "privacy-policy") {
            window.open(
              "https://www.app-whisper.com/privacy",
              "_blank",
              "noopener",
            );
            return;
          }
          const next = routeOf(value);
          if (next) navigate(next);
        }}
      />
      <Toaster />
    </SidebarProvider>
  );
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toUpperCase() || "?"
  );
}
