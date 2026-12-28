import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SettingsPage from "@/app/settings/page";
import { desktop, holdApi, makeUser, server } from "./support/msw-desktop";
import { navigation } from "./support/navigation";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const render = (element: React.ReactNode) => renderPage("/settings", element);
const page = () => within(screen.getByRole("main"));

const detail = async (label: RegExp) => {
  const row = (await screen.findByText(label)).parentElement;
  if (!row) throw new Error(`No row around the ${label} label`);
  return within(row);
};

describe("SettingsPage", () => {
  it("shows a loading state until the desktop answers", async () => {
    server.use(holdApi("/api/me"));

    render(<SettingsPage />);

    expect(page().getByText(/loading/i)).toBeInTheDocument();
  });

  it("sends the user to login when the desktop has no signed-in user", async () => {
    desktop.user = null;

    render(<SettingsPage />);

    await waitFor(() => expect(navigation.visited).toEqual(["/login"]));
  });

  it("in a plain browser with no stored user, sends the user to login", async () => {
    desktop.mode = "web";

    render(<SettingsPage />);

    await waitFor(() => expect(navigation.visited).toEqual(["/login"]));
  });

  it("shows the desktop user's profile", async () => {
    desktop.user = makeUser({
      uid: "user-1",
      display_name: "John Doe",
      email: "john@example.com",
      plan: "free",
    });

    render(<SettingsPage />);

    expect(
      (await detail(/display name/i)).getByText("John Doe"),
    ).toBeInTheDocument();
    expect(
      (await detail(/primary email/i)).getByText("john@example.com"),
    ).toBeInTheDocument();
    expect(
      (await detail(/account id/i)).getByText("user-1"),
    ).toBeInTheDocument();
  });

  it("says the user signed in through the desktop app and that sessions stay on this computer", async () => {
    render(<SettingsPage />);

    expect(
      (await detail(/sign-in method/i)).getByText("Whisper desktop app"),
    ).toBeInTheDocument();
    expect(
      (await detail(/data storage/i)).getByText("On this computer"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/cloud|synced|web account/i)).toBeNull();
  });

  it("shows initials of the first and last name in the avatar", async () => {
    desktop.user = makeUser({ display_name: "John Doe" });

    render(<SettingsPage />);

    expect(await page().findByText("JD")).toBeInTheDocument();
  });

  it("shows the first initial of a single name in the avatar", async () => {
    desktop.user = makeUser({ display_name: "John" });

    render(<SettingsPage />);

    expect(await page().findByText("J")).toBeInTheDocument();
  });

  it("uses the email for the name and avatar when the display name is empty", async () => {
    desktop.user = makeUser({ display_name: "", email: "john@example.com" });

    render(<SettingsPage />);

    expect(await page().findByText("J")).toBeInTheDocument();
    expect(
      (await detail(/display name/i)).getByText("john@example.com"),
    ).toBeInTheDocument();
  });

  it("shows the free plan and links to the WhisperApp pricing page", async () => {
    desktop.user = makeUser({ plan: "free" });

    render(<SettingsPage />);

    expect(
      (await detail(/current plan/i)).getByText("Free"),
    ).toBeInTheDocument();
    expect(
      (await detail(/current plan/i)).getByRole("link", { name: /see plans/i }),
    ).toHaveAttribute("href", "https://www.app-whisper.com/pricing");
  });

  it.each([
    { plan: "pro_plus", label: "Pro Plus" },
    { plan: null, label: "Unknown" },
    { plan: "a newer plan", label: "Unknown" },
  ])("names the plan $plan $label", async ({ plan, label }) => {
    desktop.user = makeUser({ plan });

    render(<SettingsPage />);

    expect(
      (await detail(/current plan/i)).getByText(label),
    ).toBeInTheDocument();
  });

  it("says the email is not set when the account has none", async () => {
    desktop.user = makeUser({ display_name: " ", email: "" });

    render(<SettingsPage />);

    expect(
      (await detail(/primary email/i)).getByText("Not set"),
    ).toBeInTheDocument();
    expect((await detail(/display name/i)).getByText("Guest")).toBeVisible();
  });

  it("shows the plan the desktop got from WhisperApp", async () => {
    desktop.user = makeUser({ plan: "pro" });

    render(<SettingsPage />);

    expect(
      (await detail(/current plan/i)).getByText("Pro"),
    ).toBeInTheDocument();
  });
});
