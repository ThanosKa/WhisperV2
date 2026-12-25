import type { Locator, Page } from "@playwright/test";
import { FAKE_USER } from "./fake-server";
import { expect, findWindow, test, type RunningApp } from "./fixtures";
import { askAQuestion, listenUntilTranscript } from "./flows";

const SCREENSHOT_TOLERANCE = { threshold: 0.1, maxDiffPixels: 5 };

const SCREENSHOT_LABEL = /^Screenshot •/;

const STABLE_LOOK = `
    * { pointer-events: none !important; }
    .screenshot-indicator,
    .bar-left-text-content,
    .version-info { visibility: hidden !important; }
`;

async function applyStableLook({ page }: { page: Page }) {
  await page.addStyleTag({ content: STABLE_LOOK });
}

const SIZE_LABEL_MS = 2500;

async function waitForStillWindow({ page }: { page: Page }) {
  const size = () =>
    page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`);
  let last = await size();
  let stillSince = Date.now();
  while (Date.now() - stillSince < SIZE_LABEL_MS) {
    await page.waitForTimeout(250);
    const current = await size();
    if (current !== last) {
      last = current;
      stillSince = Date.now();
    }
  }
}

async function expectWindowScreenshot({
  page,
  name,
  mask = [],
}: {
  page: Page;
  name: string;
  mask?: Locator[];
}) {
  await applyStableLook({ page });
  await page.mouse.move(0, 0);
  await waitForStillWindow({ page });
  await expect(page).toHaveScreenshot(name, { ...SCREENSHOT_TOLERANCE, mask });
}

async function askWithScreenshot(app: RunningApp) {
  const askWindow = await askAQuestion(app);
  await expect(askWindow.getByText(SCREENSHOT_LABEL)).toHaveCount(1);
  return askWindow;
}

test("header window", async ({ headerWindow }) => {
  await expect(
    headerWindow.getByRole("button", { name: "Upgrade to Pro" }),
  ).toBeVisible();
  await expectWindowScreenshot({ page: headerWindow, name: "header.png" });
});

test("Ask window", async ({ electronApp, headerWindow }) => {
  const askWindow = await askWithScreenshot({ electronApp, headerWindow });
  await expectWindowScreenshot({ page: askWindow, name: "ask.png" });
});

test("Screenshot window", async ({ electronApp, headerWindow }) => {
  const askWindow = await askWithScreenshot({ electronApp, headerWindow });
  await askWindow.getByText(SCREENSHOT_LABEL).hover();
  const screenshotWindow = await findWindow({
    electronApp,
    view: "screenshot",
  });
  await expect(
    screenshotWindow.getByRole("img", { name: "Screenshot" }),
  ).toBeVisible();
  await expectWindowScreenshot({
    page: screenshotWindow,
    name: "screenshot.png",
  });
});

test("Listen window", async ({ electronApp, headerWindow }) => {
  const listenWindow = await listenUntilTranscript({
    electronApp,
    headerWindow,
  });
  await expectWindowScreenshot({
    page: listenWindow,
    name: "listen.png",
    mask: [listenWindow.getByText(/^Listening \d\d:\d\d$/)],
  });
});

test("Settings window", async ({ electronApp, headerWindow }) => {
  await headerWindow.getByRole("button", { name: "Settings" }).hover();
  const settingsWindow = await findWindow({ electronApp, view: "settings" });
  await expect(
    settingsWindow.getByRole("switch", { name: "Stealth Mode" }),
  ).toBeEnabled();
  await expectWindowScreenshot({ page: settingsWindow, name: "settings.png" });
});

test("Settings window, Account tab", async ({ electronApp, headerWindow }) => {
  await headerWindow.getByRole("button", { name: "Settings" }).hover();
  const settingsWindow = await findWindow({ electronApp, view: "settings" });
  await settingsWindow.getByRole("tab", { name: "Account" }).click();
  await expect(
    settingsWindow.getByText(FAKE_USER.email, { exact: true }),
  ).toBeVisible();
  await expectWindowScreenshot({
    page: settingsWindow,
    name: "settings-account.png",
  });
});

test("Plan window", async ({ electronApp, headerWindow }) => {
  await headerWindow.getByRole("button", { name: "Upgrade to Pro" }).hover();
  const planWindow = await findWindow({ electronApp, view: "plan" });
  await expect(
    planWindow.getByText("40% of free Credits used", { exact: true }),
  ).toBeVisible();
  await expectWindowScreenshot({ page: planWindow, name: "plan.png" });
});

type StrandedSessionInfo = { id: string; title: string; started_at: number };
declare global {
  var api: {
    header: { getPosition: () => Promise<unknown> };
    recovery: {
      showToast: ({
        sessionInfo,
        headerBounds,
      }: {
        sessionInfo: StrandedSessionInfo;
        headerBounds: unknown;
      }) => Promise<unknown>;
    };
  };
}

const STRANDED_SESSION: StrandedSessionInfo = {
  id: "e2e-stranded-session",
  title: "Weekly planning call",
  started_at: 1_700_000_000,
};

const showRecoveryToast = ({ headerWindow }: { headerWindow: Page }) =>
  headerWindow.evaluate(async (sessionInfo) => {
    const headerBounds = await window.api.header.getPosition();
    await window.api.recovery.showToast({ sessionInfo, headerBounds });
  }, STRANDED_SESSION);

test("recovery toast window", async ({ electronApp, headerWindow }) => {
  await showRecoveryToast({ headerWindow });
  const toastWindow = await findWindow({ electronApp, view: "recoveryToast" });
  await toastWindow.waitForLoadState("load");
  await showRecoveryToast({ headerWindow });
  await expect(
    toastWindow.getByText("Resume session?", { exact: true }),
  ).toBeVisible();
  await expect(
    toastWindow.getByText(`"${STRANDED_SESSION.title}"`, { exact: true }),
  ).toBeVisible();
  await expectWindowScreenshot({
    page: toastWindow,
    name: "recovery-toast.png",
  });
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("header window signed out", async ({ headerWindow }) => {
    await expect(
      headerWindow.getByRole("button", { name: "Open browser to login" }),
    ).toBeVisible();
    await expectWindowScreenshot({
      page: headerWindow,
      name: "header-signed-out.png",
    });
  });
});

test.describe("permissions not granted", () => {
  test.use({ macPermissions: "not-determined" });

  test("permission setup window", async ({ headerWindow }) => {
    await expect(
      headerWindow.getByRole("heading", { name: "Permissions" }),
    ).toBeVisible();
    await expectWindowScreenshot({
      page: headerWindow,
      name: "permission-setup.png",
    });
  });
});
