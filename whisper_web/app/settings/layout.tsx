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
    <div className="bg-settings-canvas min-h-screen">
      <div className="px-8 py-8">
        <div className="mb-6">
          <p className="text-xs text-ink-subtle mb-1">Settings</p>
          <h1 className="text-3xl font-bold text-ink">{tab?.heading}</h1>
        </div>

        <SettingsTabs className="mb-8" />

        {children}
      </div>
    </div>
  );
}
