"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  activeSettingsTab,
  SettingsTabs,
} from "@/components/settings/settings-tabs";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const tab = activeSettingsTab(usePathname());
  return (
    <div className="min-h-screen bg-background">
      <div className="flex w-full max-w-4xl flex-col gap-4 p-6">
        <header className="flex flex-col gap-1">
          <p className="text-caption text-muted-foreground">Settings</p>
          <h1 className="text-title font-medium text-foreground">
            {tab?.heading}
          </h1>
        </header>
        <SettingsTabs className="mb-2" />
        {children}
      </div>
    </div>
  );
}
