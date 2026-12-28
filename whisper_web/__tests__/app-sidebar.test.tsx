import { render as renderInto, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { SignInProvider } from "@/lib/signed-in-user";
import {
  SidebarProvider,
  SidebarTrigger,
} from "@whisper/ui/components/sidebar";
import { desktop, makeUser } from "./support/msw-desktop";
import { navigation, startAt } from "./support/navigation";

vi.mock("next/navigation", () => import("./support/navigation"));

const render = (onSearch: () => void = vi.fn()) =>
  renderInto(
    <SidebarProvider collapsible="icon" storageKey={false}>
      <AppSidebar onSearch={onSearch} />
      <SidebarTrigger />
    </SidebarProvider>,
    { wrapper: SignInProvider },
  );

const mainNav = () => within(screen.getByRole("navigation", { name: "Main" }));

describe("AppSidebar", () => {
  beforeEach(() => {
    startAt("/activity");
    desktop.user = makeUser({
      display_name: "Test User",
      email: "test@example.com",
    });
  });

  it("links to the activity and personalize pages and marks the current one", () => {
    render();

    const activity = mainNav().getByRole("link", { name: "My Activity" });
    expect(activity).toHaveAttribute("href", "/activity/");
    expect(activity).toHaveAttribute("aria-current", "page");
    const personalize = mainNav().getByRole("link", { name: "Personalize" });
    expect(personalize).toHaveAttribute("href", "/personalize/");
    expect(personalize).not.toHaveAttribute("aria-current");
  });

  it("moves through the app router on a plain click", async () => {
    const user = userEvent.setup();
    render();

    await user.click(mainNav().getByRole("link", { name: "Personalize" }));

    expect(navigation.visited).toEqual(["/personalize"]);
  });

  it("opens the search from the search button", async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(onSearch);

    await user.click(screen.getByRole("button", { name: /^search/i }));

    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it("collapses to icons and expands again with the toggle", async () => {
    const user = userEvent.setup();
    const { container } = render();
    const sidebar = container.querySelector("[data-slot=sidebar]");
    const toggle = screen.getByRole("button", { name: "Toggle sidebar" });

    await user.click(toggle);
    expect(sidebar).toHaveAttribute("data-state", "collapsed");
    expect(sidebar).toHaveAttribute("data-collapsible", "icon");

    await user.click(toggle);
    expect(sidebar).toHaveAttribute("data-state", "expanded");
  });

  it("shows the settings submenu once the user opens it, with the login link for a guest", async () => {
    const user = userEvent.setup();
    desktop.user = null;
    render();

    const settings = mainNav().getByRole("button", { name: "Settings" });
    expect(settings).toHaveAttribute("aria-expanded", "false");
    await user.click(settings);

    expect(settings).toHaveAttribute("aria-expanded", "true");
    expect(
      mainNav().getByRole("link", { name: "Personal Profile" }),
    ).toHaveAttribute("href", "/settings/");
    expect(
      mainNav().getByRole("link", { name: "Data & Privacy" }),
    ).toHaveAttribute("href", "/settings/privacy/");
    expect(
      await mainNav().findByRole("link", { name: "Login" }),
    ).toHaveAttribute("href", "/login/");
  });

  it("starts with the settings submenu open on a settings page and marks the current page", () => {
    startAt("/settings/privacy/");
    render();

    expect(mainNav().getByRole("button", { name: "Settings" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(
      mainNav().getByRole("link", { name: "Data & Privacy" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      mainNav().getByRole("link", { name: "Personal Profile" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("shows the signed-in user and sends them to settings", async () => {
    const user = userEvent.setup();
    render();

    const account = await screen.findByRole("link", { name: /Test User/ });
    expect(account).toHaveTextContent("test@example.com");
    await user.click(account);

    expect(navigation.visited).toEqual(["/settings"]);
  });

  it("shows the email once, as the name, when the account has no name", async () => {
    desktop.user = makeUser({ display_name: "  ", email: "ann@example.com" });
    render();

    const account = await screen.findByRole("link", {
      name: /ann@example\.com/,
    });
    expect(within(account).getAllByText("ann@example.com")).toHaveLength(1);
    expect(within(account).getByText("A")).toBeInTheDocument();
  });

  it("sends a guest to login", async () => {
    const user = userEvent.setup();
    desktop.user = null;
    render();

    await user.click(await screen.findByRole("link", { name: /Guest/ }));

    expect(navigation.visited).toEqual(["/login"]);
  });
});
