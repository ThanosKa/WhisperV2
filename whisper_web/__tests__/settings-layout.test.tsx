import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SettingsLayout from "@/app/settings/layout";
import SettingsPage from "@/app/settings/page";
import PrivacySettingsPage from "@/app/settings/privacy/page";
import { SETTINGS_TABS } from "@/components/settings/settings-tabs";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const SETTINGS_ROUTES = {
  "/settings": <SettingsPage />,
  "/settings/privacy": <PrivacySettingsPage />,
};

const renderSettings = (path: keyof typeof SETTINGS_ROUTES) =>
  renderPage(path, <SettingsLayout>{SETTINGS_ROUTES[path]}</SettingsLayout>);

const page = () => within(screen.getByRole("main"));

const settingsDir = join(__dirname, "../app/settings");

const settingsPagePaths = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return settingsPagePaths(join(dir, entry.name));
    if (entry.name !== "page.tsx") return [];
    const folder = relative(settingsDir, dir).split(sep).filter(Boolean);
    return [["/settings", ...folder].join("/")];
  });

describe("settings header and tabs", () => {
  it.each([
    {
      path: "/settings",
      heading: "Personal Settings",
      current: "Personal Profile",
    },
    {
      path: "/settings/privacy",
      heading: "Data & Privacy",
      current: "Data & Privacy",
    },
  ] as const)(
    "$path shows one heading, $heading, and marks $current as the current tab",
    async ({ path, heading, current }) => {
      renderSettings(path);

      expect(
        await page().findByRole("heading", { level: 1, name: heading }),
      ).toBeInTheDocument();
      expect(page().getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(
        page().getByText("Settings", { selector: "p" }),
      ).toBeInTheDocument();

      const tabs = within(page().getByRole("navigation", { name: "Settings" }));
      expect(tabs.getAllByRole("link")).toHaveLength(2);
      expect(
        tabs.getByRole("link", { name: "Personal Profile" }),
      ).toHaveAttribute("href", "/settings");
      expect(
        tabs.getByRole("link", { name: "Data & Privacy" }),
      ).toHaveAttribute("href", "/settings/privacy");
      expect(tabs.getByRole("link", { current: "page" })).toHaveAccessibleName(
        current,
      );
    },
  );

  it("has a tab for every page under app/settings", () => {
    expect(settingsPagePaths(settingsDir).toSorted()).toEqual(
      SETTINGS_TABS.map((tab) => tab.href).toSorted(),
    );
  });
});
