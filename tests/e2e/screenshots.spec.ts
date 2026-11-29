import type { Page } from '@playwright/test';
import { FAKE_USER } from './fakeServer';
import { expect, findWindow, test, type RunningApp } from './fixtures';
import { askAQuestion, listenUntilTranscript } from './flows';

// One screenshot per window in its normal state, then one for each state the React rewrite touches
// (the recovery toast, the header signed out, the permission setup), taken on the Lit windows. Playwright's default `animations: 'disabled'`
// stops CSS animations, and the launch fixes the scale at 1.

// Not an exact match: exact failed on rendering noise in both runs tried (scaled image edges, text
// anti-aliasing, two pixels of Listen's select arrow). The tolerance is the smallest that passed
// the measured noise with a margin; Playwright's default threshold is 0.2. See ticket 02's comments.
const SCREENSHOT_TOLERANCE = { threshold: 0.1, maxDiffPixels: 5 };

// The look that does not depend on the moment or the Mac:
// - no hover: the windows are on the real screen, so the Mac's own mouse pointer may rest on one
//   and show its hover-only buttons. With pointer events off, nothing can be hovered. Chromium
//   drops a hover only on the next mouse event, so the test's own mouse moves once more: it was
//   left on Listen's toggle button by the click on "Show Transcript".
// - text that changes by itself is hidden: the date and time on Ask's screenshot label, Listen's
//   timer, and the app version. Hidden rather than masked, because their width changes too.
// Ask's screenshot label reads "Screenshot • <date> <time>"; the test finds it by the visible start.
const SCREENSHOT_LABEL = /^Screenshot •/;

const STABLE_LOOK = `
    * { pointer-events: none !important; }
    .screenshot-indicator,
    .bar-left-text-content,
    .version-info { visibility: hidden !important; }
`;

// The windows are Lit components, so the stylesheet goes into every shadow root as well as the
// document. (Playwright's `style` option did not reach these shadow roots.)
async function applyStableLook({ page }: { page: Page }) {
    await page.evaluate(css => {
        const addTo = (root: Document | ShadowRoot) => {
            const style = document.createElement('style');
            style.textContent = css;
            (root instanceof Document ? root.head : root).append(style);
            for (const element of root.querySelectorAll('*')) {
                if (element.shadowRoot) addTo(element.shadowRoot);
            }
        };
        addTo(document);
    }, STABLE_LOOK);
}

// In the development app each window has DevTools open, and DevTools draws a size label over a
// window for 2 seconds after it resizes. Wait until the window size has been still for longer.
const SIZE_LABEL_MS = 2500;

async function waitForStillWindow({ page }: { page: Page }) {
    const size = () => page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`);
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

async function expectWindowScreenshot({ page, name }: { page: Page; name: string }) {
    await applyStableLook({ page });
    await page.mouse.move(0, 0);
    await waitForStillWindow({ page });
    await expect(page).toHaveScreenshot(name, SCREENSHOT_TOLERANCE);
}

async function askWithScreenshot(app: RunningApp) {
    const askWindow = await askAQuestion(app);
    await expect(askWindow.getByText(SCREENSHOT_LABEL)).toHaveCount(1);
    return askWindow;
}

test('header window', async ({ headerWindow }) => {
    await expect(headerWindow.getByRole('button', { name: 'Upgrade to Pro' })).toBeVisible();
    await expectWindowScreenshot({ page: headerWindow, name: 'header.png' });
});

test('Ask window', async ({ electronApp, headerWindow }) => {
    const askWindow = await askWithScreenshot({ electronApp, headerWindow });
    await expectWindowScreenshot({ page: askWindow, name: 'ask.png' });
});

test('Screenshot window', async ({ electronApp, headerWindow }) => {
    const askWindow = await askWithScreenshot({ electronApp, headerWindow });
    await askWindow.getByText(SCREENSHOT_LABEL).hover();
    const screenshotWindow = await findWindow({ electronApp, view: 'screenshot' });
    await expect(screenshotWindow.getByRole('img', { name: 'Screenshot' })).toBeVisible();
    await expectWindowScreenshot({ page: screenshotWindow, name: 'screenshot.png' });
});

test('Listen window', async ({ electronApp, headerWindow }) => {
    const listenWindow = await listenUntilTranscript({ electronApp, headerWindow });
    await expectWindowScreenshot({ page: listenWindow, name: 'listen.png' });
});

test('Settings window', async ({ electronApp, headerWindow }) => {
    await headerWindow.getByRole('button', { name: 'Settings' }).hover();
    const settingsWindow = await findWindow({ electronApp, view: 'settings' });
    await expect(settingsWindow.getByText(`Account: ${FAKE_USER.email}`, { exact: true })).toBeVisible();
    await expectWindowScreenshot({ page: settingsWindow, name: 'settings.png' });
});

test('Plan window', async ({ electronApp, headerWindow }) => {
    await headerWindow.getByRole('button', { name: 'Upgrade to Pro' }).hover();
    const planWindow = await findWindow({ electronApp, view: 'plan' });
    await expect(planWindow.getByText(`You have ${FAKE_USER.apiQuota.remaining} responses left.`, { exact: true })).toBeVisible();
    await expectWindowScreenshot({ page: planWindow, name: 'plan.png' });
});

// The three states below are reached offline, with the app's own code unchanged:
// - recovery toast: the app offers it at start for a listen session that never ended. That offer is
//   sent once, while main is still making the toast window, and is lost if the page is not ready: a
//   run that seeded the database for it showed no toast. So the test makes the header's own call
//   (`mainHeader.showRecoveryToast`, what the header makes when a stranded session is found). The
//   toast, and the way main places and shows it, are the real ones.
// - header signed out: the profile has no saved sign-in.
// - permission setup: the header shows it when a signed-in user's microphone and screen access is not
//   granted. The test preload answers 'not-determined' for both (support/main-preload.js), as macOS
//   does before the first ask, so no OS setting is touched. It could be forced offline: yes.
// The part of the preload's `window.api` this test calls (src/preload/preload.ts).
type StrandedSessionInfo = { id: string; title: string; started_at: number };
declare global {
    interface Window {
        api: {
            mainHeader: {
                getHeaderPosition: () => Promise<unknown>;
                showRecoveryToast: (sessionInfo: StrandedSessionInfo, headerBounds: unknown) => Promise<unknown>;
            };
        };
    }
}

const STRANDED_SESSION: StrandedSessionInfo = { id: 'e2e-stranded-session', title: 'Weekly planning call', started_at: 1_700_000_000 };

const showRecoveryToast = ({ headerWindow }: { headerWindow: Page }) =>
    headerWindow.evaluate(async sessionInfo => {
        const headerBounds = await window.api.mainHeader.getHeaderPosition();
        await window.api.mainHeader.showRecoveryToast(sessionInfo, headerBounds);
    }, STRANDED_SESSION);

// Skipped: its baseline was never captured on Lit (the Electron run that would create it was not
// allowed), and the Lit toast is gone (ticket 06 of step 5-6), so there is no Lit image to compare
// the React toast with. The test is written and type-checks but has never run. See tickets 02 and 06.
test.fixme('recovery toast window', async ({ electronApp, headerWindow }) => {
    // The first call makes the toast window, and main sends the session once its page has loaded.
    // The second call finds the loaded window and sends at once.
    await showRecoveryToast({ headerWindow });
    const toastWindow = await findWindow({ electronApp, view: 'recoveryToast' });
    await toastWindow.waitForLoadState('load');
    await showRecoveryToast({ headerWindow });
    await expect(toastWindow.getByText('Resume session?', { exact: true })).toBeVisible();
    await expect(toastWindow.getByText(`"${STRANDED_SESSION.title}"`, { exact: true })).toBeVisible();
    await expectWindowScreenshot({ page: toastWindow, name: 'recovery-toast.png' });
});

test.describe('signed out', () => {
    test.use({ signedIn: false });

    test('header window signed out', async ({ headerWindow }) => {
        await expect(headerWindow.getByRole('button', { name: 'Open browser to login' })).toBeVisible();
        await expectWindowScreenshot({ page: headerWindow, name: 'header-signed-out.png' });
    });
});

test.describe('permissions not granted', () => {
    test.use({ macPermissions: 'not-determined' });

    test('permission setup window', async ({ headerWindow }) => {
        await expect(headerWindow.getByRole('heading', { name: 'Permissions' })).toBeVisible();
        await expectWindowScreenshot({ page: headerWindow, name: 'permission-setup.png' });
    });
});
