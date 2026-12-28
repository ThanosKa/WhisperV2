import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/login/page";
import { desktop, makeUser, server } from "./support/msw-desktop";
import { navigation } from "./support/navigation";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const open = () => renderPage("/login", <LoginPage />);
const page = () => within(screen.getByRole("main"));

describe("LoginPage", () => {
  it("in a plain browser, tells the user to open the desktop app", async () => {
    desktop.mode = "web";

    open();

    expect(
      await page().findByRole("heading", { name: "Welcome to Whisper" }),
    ).toBeInTheDocument();
    expect(
      page().getByText("Open the Whisper desktop app to see your dashboard."),
    ).toBeInTheDocument();
    expect(page().queryByRole("button")).toBeNull();
  });

  it("in the desktop app with no signed-in user, asks the user to sign in there", async () => {
    desktop.user = null;

    open();

    expect(
      await page().findByText(
        "Sign in to the Whisper desktop app, then check again.",
      ),
    ).toBeInTheDocument();
    expect(
      page().getByRole("button", { name: "Check again" }),
    ).toBeInTheDocument();
  });

  it("shows at /login/, the path the static export serves", async () => {
    desktop.user = null;

    renderPage("/login/", <LoginPage />);

    expect(
      await page().findByRole("button", { name: "Check again" }),
    ).toBeInTheDocument();
    expect(navigation.visited).toEqual([]);
  });

  it("opens settings once the user has signed in and checks again", async () => {
    desktop.user = null;
    const user = userEvent.setup();
    open();
    const checkAgain = await page().findByRole("button", {
      name: "Check again",
    });

    desktop.user = makeUser({ display_name: "Later User" });
    await user.click(checkAgain);

    await vi.waitFor(() => expect(navigation.visited).toEqual(["/settings"]));
  });

  it("opens settings when the desktop user is already signed in", async () => {
    desktop.user = makeUser();

    open();

    await vi.waitFor(() => expect(navigation.visited).toEqual(["/settings"]));
  });

  it("offers to try again when the desktop fails to answer", async () => {
    server.use(
      http.get("/api/me", () =>
        HttpResponse.json({ error: "x" }, { status: 500 }),
      ),
    );

    open();

    expect(
      await page().findByText("Could not reach the Whisper desktop app."),
    ).toBeInTheDocument();
    expect(
      page().getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
