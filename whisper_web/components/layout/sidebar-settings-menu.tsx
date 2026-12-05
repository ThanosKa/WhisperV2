"use client";

import Link from "next/link";

import { LogOut } from "lucide-react";
import {
  activeSettingsTab,
  SETTINGS_TABS,
} from "@/components/settings/settings-tabs";
import { SidebarIcon } from "./sidebar-icon";
import { ANIMATION_DURATION } from "./use-sidebar-animation";

type SidebarSettingsMenuProps = {
  normalizedPath: string;
  isAuthenticatedUser: boolean;
  style: React.CSSProperties;
};

export function SidebarSettingsMenu({
  normalizedPath,
  isAuthenticatedUser,
  style,
}: SidebarSettingsMenuProps) {
  const active = activeSettingsTab(normalizedPath);

  return (
    <section
      id="settings-submenu"
      className="overflow-hidden"
      style={style}
      aria-labelledby="settings-button"
    >
      <ul className="mt-[4px] space-y-0 pl-[22px]" role="menu">
        {SETTINGS_TABS.map((subItem) => {
          const isSubItemActive = subItem === active;

          return (
            <li key={subItem.id} role="none">
              <Link
                href={subItem.href}
                className={`
                                  group flex items-center rounded-lg px-[12px] py-[8px] text-[13px] gap-x-[9px]
                      focus:outline-hidden
                                  ${isSubItemActive ? "bg-sidebar-accent text-sidebar-foreground" : "text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-hover"}
                      transition-colors duration-${ANIMATION_DURATION.COLOR_TRANSITION} ease-out
                                `}
                style={{ willChange: "background-color, color" }}
                role="menuitem"
                aria-label={subItem.ariaLabel}
                aria-current={isSubItemActive ? "page" : undefined}
              >
                <SidebarIcon
                  icon={subItem.icon}
                  alt={`${subItem.name} icon`}
                  className="h-4 w-4 shrink-0"
                />
                <span className="whitespace-nowrap">{subItem.name}</span>
              </Link>
            </li>
          );
        })}
        {!isAuthenticatedUser && (
          <li role="none">
            <Link
              href="/login"
              className={`
                                group flex items-center rounded-lg px-[12px] py-[8px] text-[13px] gap-x-[9px]
                                text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-hover w-full
                                transition-colors duration-${ANIMATION_DURATION.COLOR_TRANSITION} ease-out
                                focus:outline-hidden
                            `}
              style={{ willChange: "background-color, color" }}
              role="menuitem"
              aria-label="Login"
            >
              <LogOut
                className="h-3.5 w-3.5 shrink-0 transform -scale-x-100"
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">Login</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
