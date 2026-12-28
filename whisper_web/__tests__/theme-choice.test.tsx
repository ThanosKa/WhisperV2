import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "@/app/settings/page";
import { chooseTheme } from "@/lib/theme";
import { THEME_SCRIPT } from "@/lib/theme-script";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const root = document.documentElement;
const isDark = () => root.classList.contains("dark");

const FAKE_SYSTEM = `window.matchMedia = () => ({
  get matches() { return document.documentElement.dataset.system === "dark"; },
  addEventListener: (type, listener) => document.addEventListener("system-" + type, listener),
});`;

const run = (code: string) => {
  const script = document.createElement("script");
  script.textContent = code;
  document.head.append(script);
  script.remove();
};

const openPage = ({ system }: { system: "light" | "dark" }) => {
  root.dataset.system = system;
  root.classList.remove("dark");
  run(FAKE_SYSTEM);
  run(THEME_SCRIPT);
};

const changeSystem = ({ to }: { to: "light" | "dark" }) => {
  root.dataset.system = to;
  document.dispatchEvent(new Event("system-change"));
};

afterEach(() => {
  chooseTheme("system");
  root.classList.remove("dark");
  delete root.dataset.system;
});

describe("the dashboard's light and dark", () => {
  it("follows the system until the user chooses", () => {
    openPage({ system: "dark" });
    expect(isDark()).toBe(true);

    changeSystem({ to: "light" });
    expect(isDark()).toBe(false);
  });

  it("keeps the choice when the system changes and when the page opens again", () => {
    openPage({ system: "dark" });

    chooseTheme("light");
    expect(isDark()).toBe(false);
    changeSystem({ to: "dark" });
    expect(isDark()).toBe(false);

    openPage({ system: "dark" });
    expect(isDark()).toBe(false);
  });

  it("goes back to the system's setting", () => {
    openPage({ system: "dark" });
    chooseTheme("light");

    chooseTheme("system");

    expect(isDark()).toBe(true);
  });

  it("is chosen on the settings page", async () => {
    openPage({ system: "dark" });
    renderPage("/settings", <SettingsPage />);
    expect(await screen.findByRole("radio", { name: "System" })).toBeChecked();

    await userEvent.click(screen.getByRole("radio", { name: "Light" }));

    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "Light" })).toBeChecked(),
    );
    expect(isDark()).toBe(false);
    act(() => chooseTheme("dark"));
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(isDark()).toBe(true);
  });
});
