import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import ActivityPage from "@/app/activity/page";
import SessionDetailsPage from "@/app/activity/details/page";
import LoginPage from "@/app/login/page";
import PersonalizePage from "@/app/personalize/page";
import SettingsPage from "@/app/settings/page";
import {
  desktop,
  makeMeeting,
  makeUser,
  sentRequests,
  server,
} from "./support/desktop";
import { navigation } from "./support/navigation";
import { renderPage } from "./support/render-page";

vi.mock("next/navigation", () => import("./support/navigation"));

const PAGES: Record<string, () => ReactNode> = {
  "/": () => <Home />,
  "/activity": () => <ActivityPage />,
  "/activity/details?sessionId=meeting-1": () => <SessionDetailsPage />,
  "/settings": () => <SettingsPage />,
  "/personalize": () => <PersonalizePage />,
  "/login": () => <LoginPage />,
};
const GATED = Object.keys(PAGES).filter((path) => path !== "/login");

const open = (path: string) => {
  const page = PAGES[path];
  if (!page) throw new Error(`No page at ${path}`);
  return renderPage(path, page());
};

const requests = () =>
  sentRequests
    .map((request) => {
      const [method = "", url = ""] = request.split(" ");
      return `${method} ${new URL(url).pathname}`;
    })
    .sort();
const identityReads = () =>
  requests().filter((request) => request === "GET /api/me");

const quiet = () => new Promise((resolve) => setTimeout(resolve, 200));

const landsAt = async (href: string) => {
  await waitFor(() => expect(navigation.visited.at(-1)).toBe(href));
  await quiet();
  expect(navigation.visited.at(-1)).toBe(href);
};

beforeEach(() => {
  desktop.user = makeUser({ display_name: "Test User", plan: "pro" });
  desktop.sessions = [makeMeeting({ id: "meeting-1", title: "Team Sync" })];
});

describe("signed in on the desktop", () => {
  it("shows the activity", async () => {
    open("/activity");

    expect(await screen.findByText("Your Past Activity")).toBeInTheDocument();
    expect(await screen.findByText("Team Sync")).toBeInTheDocument();
  });

  it("shows the user's name, email and plan on settings", async () => {
    open("/settings");

    expect(await screen.findByText("test@example.com")).toBeInTheDocument();
    expect(screen.getAllByText("Test User").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Pro" })).toBeInTheDocument();
  });

  it("shows the user in the sidebar, whose avatar opens settings", async () => {
    const user = userEvent.setup();
    open("/activity");

    await user.click(
      await screen.findByRole("button", { name: "User: Test User" }),
    );

    expect(navigation.visited).toContain("/settings");
  });

  it("goes from / to /personalize", async () => {
    open("/");

    await landsAt("/personalize");
  });

  it("goes from /login to /settings", async () => {
    open("/login");

    await landsAt("/settings");
  });

  it("shows the pages when the desktop data fails but the user reads", async () => {
    server.use(
      http.all("/api/conversations/*", () =>
        HttpResponse.json({ error: "x" }, { status: 500 }),
      ),
    );
    open("/activity");

    expect(await screen.findByText("Your Past Activity")).toBeInTheDocument();
    await quiet();
    expect(navigation.visited).not.toContain("/login");
  });
});

describe("signed out on the desktop", () => {
  beforeEach(() => {
    desktop.user = null;
  });

  it.each(GATED)("sends %s to /login", async (path) => {
    open(path);

    await landsAt("/login");
  });

  it("shows a guest in the sidebar, whose avatar opens login", async () => {
    const user = userEvent.setup();
    renderPage("/login", <LoginPage />);

    await user.click(
      await screen.findByRole("button", { name: "User: Guest" }),
    );

    expect(navigation.visited.at(-1)).toBe("/login");
  });

  it.fails("S12: sends settings to /login once", async () => {
    open("/settings");

    await landsAt("/login");
    expect(navigation.visited).toEqual(["/login"]);
  });

  it.fails("Y1: reads no desktop data before sending activity to /login", async () => {
    open("/activity");

    await landsAt("/login");
    expect(requests()).toEqual(["GET /api/me"]);
  });

  it.fails("S9: asks the user to sign in to the desktop, then checks again", async () => {
    const user = userEvent.setup();
    open("/login");
    const checkAgain = await screen.findByRole("button", {
      name: /check again/i,
    });
    expect(
      screen.getByText(/sign in to the whisper desktop app/i),
    ).toBeInTheDocument();

    desktop.user = makeUser({ display_name: "Later User" });
    await user.click(checkAgain);

    await landsAt("/settings");
    expect(identityReads()).toHaveLength(2);
  });
});

describe("a plain browser tab, with no desktop behind it", () => {
  beforeEach(() => {
    desktop.mode = "web";
  });

  it.each(["/activity", "/settings"])("sends %s to /login", async (path) => {
    open(path);

    await landsAt("/login");
  });

  it.fails("A04: sends / to /login", async () => {
    open("/");

    await landsAt("/login");
    expect(navigation.visited).not.toContain("/personalize");
  });

  it.fails("S9, J30: tells the user to open the desktop app, with no sign-in link", async () => {
    open("/login");

    expect(
      await screen.findByText(
        "Open the Whisper desktop app to see your dashboard.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sign in/i })).toBeNull();
    expect(document.querySelector('a[href*="localhost:3000"]')).toBeNull();
  });
});

describe("A05: a desktop that fails to answer", () => {
  beforeEach(() => {
    server.use(
      http.all("/api/*", () =>
        HttpResponse.json({ error: "x" }, { status: 500 }),
      ),
    );
  });

  it.fails("says it could not reach the desktop and offers to try again", async () => {
    const user = userEvent.setup();
    open("/activity");

    await user.click(await screen.findByRole("button", { name: "Try again" }));

    expect(
      screen.getByText("Could not reach the Whisper desktop app."),
    ).toBeInTheDocument();
    await waitFor(() => expect(identityReads()).toHaveLength(2));
    expect(requests()).toEqual(["GET /api/me", "GET /api/me"]);
    expect(navigation.visited).not.toContain("/login");
  });
});

describe("Y1, S8: one read of the signed-in user per page load", () => {
  const cases: {
    path: string;
    ready: () => Promise<unknown>;
    sent: string[];
  }[] = [
    {
      path: "/",
      ready: () => landsAt("/personalize"),
      sent: ["GET /api/me"],
    },
    {
      path: "/activity",
      ready: () => screen.findByText("Team Sync"),
      sent: [
        "GET /api/conversations/meetings",
        "GET /api/conversations/questions",
        "GET /api/conversations/stats",
        "GET /api/me",
      ],
    },
    {
      path: "/settings",
      ready: () => screen.findByText("test@example.com"),
      sent: ["GET /api/me"],
    },
    {
      path: "/personalize",
      ready: () =>
        waitFor(() => expect(requests()).toContain("GET /api/presets")),
      sent: ["GET /api/me", "GET /api/presets"],
    },
    {
      path: "/login",
      ready: () => landsAt("/settings"),
      sent: ["GET /api/me"],
    },
  ];

  for (const { path, ready, sent } of cases) {
    it.fails(`at ${path}`, async () => {
      open(path);

      await ready();
      await quiet();
      expect(requests()).toEqual(sent);
    });
  }

  it.fails("S3: asks for the meetings once on the activity page", async () => {
    open("/activity");

    await screen.findByText("Team Sync");
    await quiet();
    expect(
      requests().filter((r) => r === "GET /api/conversations/meetings"),
    ).toHaveLength(1);
  });
});
