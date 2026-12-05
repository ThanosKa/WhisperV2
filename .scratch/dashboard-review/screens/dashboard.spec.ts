import { expect, test as base, type Page } from "@playwright/test";
import {
  FIXTURE_NOW,
  fixtureState,
} from "../../../whisper_web/__tests__/support/fixture";
import type { Scenario } from "./scenarios";

const port = Number(process.env["SCREENS_PORT"]);
const urlOf = ({ scenario, path }: { scenario: Scenario; path: string }) =>
  `http://${scenario}.localhost:${port}${path}`;

const fixture = fixtureState();
const sessionOfTitle = (title: string) => {
  const found = fixture.sessions.find((s) => s.title === title);
  if (!found) throw new Error(`fixture has no session titled ${title}`);
  return found.id;
};
// A meeting with a rich summary, and a question with five exchanges.
const MEETING_ID = sessionOfTitle("Product Roadmap Review");
const QUESTION_ID = sessionOfTitle("Testing Strategy");

const test = base.extend({
  page: async ({ page }, use) => {
    // Same wall clock in every run, so greetings, stats and dates never move.
    await page.clock.setFixedTime(FIXTURE_NOW * 1000);
    // Nothing leaves the machine: a remote fetch would make a shot depend on the network.
    await page.route(
      (url) => !url.hostname.endsWith("localhost"),
      (route) => route.abort(),
    );
    await use(page);
  },
});

const spinners = (page: Page) => page.locator(".animate-spin");

// Network quiet, fonts decoded, no loading spinner left, two frames painted.
const settle = async (page: Page, { allowSpinner = false } = {}) => {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  if (!allowSpinner) await expect(spinners(page)).toHaveCount(0);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
};

const shoot = async (page: Page, name: string) => {
  await expect(page).toHaveScreenshot(`${name}.png`);
};

type Visit = {
  name: string;
  scenario: Scenario;
  path: string;
  // Where the page ends up when it redirects.
  landsAt?: RegExp;
  // Seeds the signed-in user the way a plain browser keeps it.
  storedUser?: boolean;
  allowSpinner?: boolean;
  // Drops setTimeout(fn, 1000) calls: the login page's redirect to /settings.
  dropOneSecondTimers?: boolean;
  // Waits until the page has finished drawing its state.
  ready?: (page: Page) => Promise<void>;
  // Runs after the page has settled, before the shot.
  act?: (page: Page) => Promise<void>;
};

const textVisible = (text: string | RegExp) => async (page: Page) => {
  await expect(page.getByText(text).first()).toBeVisible();
};

const LOGIN = /\/login\/?$/;

const openSearch = async (page: Page) => {
  await page.getByRole("button", { name: "Open search" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByPlaceholder("Search conversations...")).toBeFocused();
};

const typeInSearch = async ({
  page,
  text,
  done,
}: {
  page: Page;
  text: string;
  done: string | RegExp;
}) => {
  await openSearch(page);
  await page.getByPlaceholder("Search conversations...").pressSequentially(text);
  await expect(page.getByRole("dialog").getByText(done).first()).toBeVisible();
  await settle(page);
};

const searchCase = ({
  name,
  scenario = "full",
  text,
  done,
}: {
  name: string;
  scenario?: Scenario;
  text?: string;
  done?: string | RegExp;
}): Visit => ({
  name,
  scenario,
  path: "/activity/",
  ready: textVisible("Your Past Activity"),
  act: async (page) => {
    if (text === undefined || done === undefined) await openSearch(page);
    else await typeInSearch({ page, text, done });
  },
});

const VISITS: Visit[] = [
  // Root. Signed in, the desktop sends it on to /personalize.
  {
    name: "root--signed-in",
    scenario: "full",
    path: "/",
    landsAt: /\/personalize\/?$/,
    ready: textVisible("Brainstorm"),
  },
  {
    name: "root--signed-out",
    scenario: "signedout",
    path: "/",
    landsAt: LOGIN,
    ready: textVisible("Welcome to Whisper"),
  },
  {
    name: "root--plain-browser",
    scenario: "plain",
    path: "/",
    landsAt: /\/personalize\/?$/,
  },

  // Activity
  {
    name: "activity--meetings",
    scenario: "full",
    path: "/activity/",
    ready: textVisible("Team Sync #1"),
  },
  {
    name: "activity--questions",
    scenario: "full",
    path: "/activity/",
    ready: textVisible("Team Sync #1"),
    act: async (page) => {
      await page.getByRole("button", { name: "Questions" }).click();
      await expect(page.getByText("Question #1").first()).toBeVisible();
      await settle(page);
    },
  },
  {
    name: "activity--delete-confirm",
    scenario: "full",
    path: "/activity/",
    ready: textVisible("Team Sync #1"),
    act: async (page) => {
      await page.getByRole("button", { name: /delete/i }).first().click();
      await expect(page.getByRole("alertdialog").or(page.getByRole("dialog"))).toBeVisible();
      await settle(page);
    },
  },

  // Details
  {
    name: "details--meeting",
    scenario: "full",
    path: `/activity/details/?sessionId=${MEETING_ID}`,
    ready: textVisible("Product Roadmap Review"),
  },
  {
    name: "details--question",
    scenario: "full",
    path: `/activity/details/?sessionId=${QUESTION_ID}`,
    ready: textVisible("Testing Strategy"),
  },
  {
    name: "details--missing-id",
    scenario: "full",
    path: "/activity/details/?sessionId=does-not-exist",
    ready: textVisible("Session not found"),
  },
  {
    // The brief said ?id=. The page reads ?sessionId=, so ?id= shows no session.
    name: "details--wrong-param-id",
    scenario: "full",
    path: `/activity/details/?id=${MEETING_ID}`,
    allowSpinner: true,
  },

  // Personalize, settings, login, static pages
  {
    name: "personalize--default",
    scenario: "full",
    path: "/personalize/",
    ready: textVisible("Brainstorm"),
  },
  {
    name: "settings--default",
    scenario: "full",
    path: "/settings/",
    ready: textVisible("dev@example.com"),
  },
  {
    name: "settings--privacy",
    scenario: "full",
    path: "/settings/privacy/",
    ready: textVisible(/privacy/i),
  },
  {
    name: "settings--billing",
    scenario: "full",
    path: "/settings/billing/",
    ready: textVisible(/billing|plan/i),
  },
  {
    name: "login--default",
    scenario: "signedout",
    path: "/login/",
    ready: textVisible("Welcome to Whisper"),
  },
  {
    // The page shows "Sync Complete!" and, 1s later, pushes /settings.
    name: "login--signed-in-redirects-to-settings",
    scenario: "full",
    path: "/login/",
    landsAt: /\/settings\/?$/,
    ready: textVisible("dev@example.com"),
  },
  {
    // Same page with that 1s redirect timer dropped, so the transient state holds still.
    name: "login--signed-in-sync-complete",
    scenario: "full",
    path: "/login/",
    dropOneSecondTimers: true,
    ready: textVisible("Sync Complete!"),
  },
  { name: "help--default", scenario: "full", path: "/help/" },
  { name: "download--default", scenario: "full", path: "/download/" },

  // Search popup, opened from the sidebar button like a user would
  searchCase({ name: "search--empty-query" }),
  searchCase({ name: "search--results", text: "Team", done: "End." }),
  searchCase({
    name: "search--no-results",
    text: "zzzz",
    done: /No results found/,
  }),
  searchCase({ name: "search--help", text: "?", done: "Help with searching" }),
  searchCase({
    name: "search--summary-scope-results",
    text: "#roadmap",
    done: "End.",
  }),

  // Empty account: signed in, no sessions, no presets
  {
    name: "activity--empty",
    scenario: "empty",
    path: "/activity/",
    ready: textVisible("Your Past Activity"),
  },
  {
    name: "activity--empty-questions",
    scenario: "empty",
    path: "/activity/",
    ready: textVisible("Your Past Activity"),
    act: async (page) => {
      await page.getByRole("button", { name: "Questions" }).click();
      await settle(page);
    },
  },
  {
    name: "personalize--empty",
    scenario: "empty",
    path: "/personalize/",
    ready: textVisible(/personalize|preset|prompt/i),
  },
  searchCase({
    name: "search--empty-account-no-results",
    scenario: "empty",
    text: "Team",
    done: /No results found/,
  }),

  // Every read fails: the profile read fails too, so the dashboard sees a signed-out user
  {
    name: "activity--api-fail-all",
    scenario: "fail",
    path: "/activity/",
    landsAt: LOGIN,
  },
  {
    name: "details--api-fail-all",
    scenario: "fail",
    path: `/activity/details/?sessionId=${MEETING_ID}`,
    landsAt: LOGIN,
  },
  {
    name: "settings--api-fail-all",
    scenario: "fail",
    path: "/settings/",
    landsAt: LOGIN,
  },
  {
    name: "personalize--api-fail-all",
    scenario: "fail",
    path: "/personalize/",
    landsAt: LOGIN,
  },

  // Signed in, but sessions, presets and details fail
  {
    name: "activity--api-fail-data",
    scenario: "faildata",
    path: "/activity/",
    ready: textVisible("Your Past Activity"),
  },
  {
    name: "details--api-fail-data",
    scenario: "faildata",
    path: `/activity/details/?sessionId=${MEETING_ID}`,
    ready: textVisible("Session not found"),
  },
  {
    name: "settings--api-fail-data",
    scenario: "faildata",
    path: "/settings/",
    ready: textVisible("dev@example.com"),
  },
  {
    name: "personalize--api-fail-data",
    scenario: "faildata",
    path: "/personalize/",
    ready: textVisible(/personalize|preset|prompt/i),
  },

  // Signed out on the desktop
  {
    name: "activity--signed-out",
    scenario: "signedout",
    path: "/activity/",
    landsAt: LOGIN,
  },
  {
    name: "settings--signed-out",
    scenario: "signedout",
    path: "/settings/",
    landsAt: LOGIN,
  },

  // Plain browser: only static files, /api/* answers 404
  {
    name: "login--plain-browser",
    scenario: "plain",
    path: "/login/",
    ready: textVisible("Welcome to Whisper"),
  },
  {
    name: "activity--plain-browser-signed-out",
    scenario: "plain",
    path: "/activity/",
    landsAt: LOGIN,
  },
  {
    name: "activity--plain-browser-signed-in",
    scenario: "plain",
    path: "/activity/",
    storedUser: true,
    ready: textVisible("Your Past Activity"),
  },
];

for (const visit of VISITS) {
  test(visit.name, async ({ page }) => {
    if (visit.dropOneSecondTimers) {
      await page.addInitScript(() => {
        const realSetTimeout = window.setTimeout.bind(window);
        window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) =>
          delay === 1000 ? 0 : realSetTimeout(handler, delay, ...args)) as typeof window.setTimeout;
      });
    }
    if (visit.storedUser) {
      await page.addInitScript(() => {
        localStorage.setItem(
          "whisper_user",
          JSON.stringify({
            uid: "dev_user",
            display_name: "Dev User",
            email: "dev@example.com",
          }),
        );
      });
    }
    await page.goto(urlOf(visit));
    if (visit.landsAt) await page.waitForURL(visit.landsAt);
    await settle(page, { allowSpinner: visit.allowSpinner ?? false });
    await visit.ready?.(page);
    await visit.act?.(page);
    await settle(page, { allowSpinner: visit.allowSpinner ?? false });
    await shoot(page, visit.name);
  });
}
