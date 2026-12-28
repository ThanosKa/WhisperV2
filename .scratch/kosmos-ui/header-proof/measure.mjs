// Ticket 09: renders the built header window (out/renderer/header) in headless Chromium, in every
// state the header and the first-run setup can show, over a bright and a dark background, with a
// fake window.api. Saves a screenshot of each state, and measures what must not move: the window
// size the page asks main for (header.resize) and every -webkit-app-region area (drag or no-drag).
//
//   node .scratch/kosmos-ui/header-proof/measure.mjs <renderer dir> <label> <out dir>
//
// Run once on dev ("before") and once on the branch ("after") into the same <out dir>, then
// `compare.mjs <out dir>`. No Electron: nothing opens on the screen.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const [rendererDir, label, outDir] = process.argv.slice(2);
if (!rendererDir || !label || !outDir) {
  console.error("usage: measure.mjs <renderer dir> <label> <out dir>");
  process.exit(2);
}

const PENDING = { __pending: true };
const SIGNED_IN = { isLoggedIn: true, currentUser: { uid: "proof-user", displayName: "Proof", email: null, plan: { name: "free" } } };
const SIGNED_OUT = { isLoggedIn: false, currentUser: null };
const CREDITS = { balance: 1200, grants: [{ source: "free", remaining: 1200, expiresAt: null }] };
const permissions = (microphone, screen) => ({ microphone, screen, needsSetup: true });

const MAIN = { width: 600, height: 50 };
const AUTH = { width: 260, height: 50 };
const SETUP = { width: 950, height: 750 };

/* One entry per state: the viewport (the window size main gives that kind), what window.api answers,
   the events main sends, and the clicks a person makes, in order. */
const STATES = [
  { name: "main-before-session", size: MAIN, answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": { microphone: "granted", screen: "granted", needsSetup: false } } },
  {
    name: "main-toggling",
    size: MAIN,
    answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": { microphone: "granted", screen: "granted", needsSetup: false }, "listen.changeSession": PENDING },
    clicks: ['button[aria-label="Listen"]'],
  },
  {
    name: "main-in-session",
    size: MAIN,
    answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": { microphone: "granted", screen: "granted", needsSetup: false }, "listen.isWindowVisible": true },
    events: [["listen:change-session-result", { success: true, nextStatus: "inSession" }], ["listen:window-visibility", true]],
  },
  {
    name: "main-paused",
    size: MAIN,
    answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": { microphone: "granted", screen: "granted", needsSetup: false } },
    events: [["listen:change-session-result", { success: true, nextStatus: "paused" }]],
  },
  {
    name: "main-after-session",
    size: MAIN,
    answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": { microphone: "granted", screen: "granted", needsSetup: false } },
    events: [["listen:change-session-result", { success: true, nextStatus: "afterSession" }]],
  },
  { name: "signin-idle", size: AUTH, answers: { "auth.getCurrentUser": SIGNED_OUT } },
  {
    name: "signin-waiting",
    size: AUTH,
    answers: { "auth.getCurrentUser": SIGNED_OUT, "auth.startWebappAuth": PENDING },
    clicks: ["button:has-text('Open browser to login')"],
    events: [["auth:notify-started"]],
  },
  { name: "setup-not-asked", size: SETUP, answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": permissions("not-determined", "not-determined") } },
  {
    name: "setup-requesting",
    size: SETUP,
    answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": permissions("not-determined", "not-determined"), "permissions.requestMicrophone": PENDING },
    clicks: ["button:has-text('Request')"],
  },
  { name: "setup-one-granted", size: SETUP, answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": permissions("granted", "not-determined") } },
  { name: "setup-denied", size: SETUP, answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": permissions("denied", "denied") } },
  { name: "setup-ready", size: SETUP, answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": permissions("granted", "granted") } },
  {
    name: "setup-commands",
    size: SETUP,
    answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": permissions("granted", "granted") },
    clicks: ["button:has-text('Next')"],
  },
  {
    // Signed out, the setup opens from Settings (settings:show-permission-onboarding) and its last step says Login.
    name: "setup-commands-signed-out",
    size: SETUP,
    answers: { "auth.getCurrentUser": SIGNED_OUT, "permissions.check": permissions("granted", "not-determined") },
    events: [["settings:show-permission-onboarding"]],
    clicks: ["button:has-text('Next')"],
  },
  {
    // The close × with its hint shown (after only: before, the hint was the native title, which a screenshot cannot show).
    name: "setup-close-hover",
    size: SETUP,
    answers: { "auth.getCurrentUser": SIGNED_IN, "permissions.check": permissions("not-determined", "not-determined") },
    hover: 'button[aria-label="Close application"]',
  },
];

const BACKGROUNDS = {
  bright: `
    background: #f7f7f2;
    background-image:
      radial-gradient(circle at 18% 30%, #ffcf3f 0 60px, transparent 61px),
      radial-gradient(circle at 70% 70%, #3fa7ff 0 90px, transparent 91px),
      linear-gradient(90deg, transparent 0 48%, #e2382f 48% 52%, transparent 52%),
      repeating-linear-gradient(0deg, #f7f7f2 0 18px, #d9d9d4 18px 19px);`,
  dark: `
    background: #0d1117;
    background-image:
      radial-gradient(circle at 18% 30%, #7c5cff 0 60px, transparent 61px),
      radial-gradient(circle at 70% 70%, #00c2a8 0 90px, transparent 91px),
      linear-gradient(90deg, transparent 0 48%, #ff6b3d 48% 52%, transparent 52%),
      repeating-linear-gradient(0deg, #0d1117 0 18px, #1f2630 18px 19px);`,
};

function fakeApi(answers) {
  const listeners = new Map();
  window.__calls = [];
  const call = (key) => (payload) => {
    if (key === "events.on") {
      const { channel, listener } = payload;
      if (!listeners.has(channel)) listeners.set(channel, new Set());
      listeners.get(channel).add(listener);
      return () => listeners.get(channel).delete(listener);
    }
    window.__calls.push([key, payload ?? null]);
    const answer = answers[key];
    if (answer && answer.__pending) return new Promise(() => {});
    return Promise.resolve(answer);
  };
  const feature = (name) => new Proxy({}, { get: (_, method) => (method === "then" ? undefined : call(`${name}.${String(method)}`)) });
  window.api = new Proxy({}, { get: (_, name) => (name === "env" ? { API_BASE_URL: "https://example.invalid" } : feature(String(name))) });
  window.__emit = (channel, args) => {
    for (const listener of listeners.get(channel) ?? []) listener(args);
  };
}

/* Every element that sets -webkit-app-region (drag or no-drag), with its box, and the window size the
   page asked main for last. */
function measureInPage() {
  // The property is inherited: list only the elements that set it (where it differs from the parent's).
  const regionOf = (element) => (element ? getComputedStyle(element).getPropertyValue("-webkit-app-region") || "none" : "none");
  const regions = [];
  for (const element of document.querySelectorAll("#root *")) {
    const region = regionOf(element);
    if (region === regionOf(element.parentElement)) continue;
    const box = element.getBoundingClientRect();
    const name = element.getAttribute("aria-label") ?? element.textContent?.trim().slice(0, 30) ?? "";
    regions.push({ region, tag: element.tagName.toLowerCase(), name, box: [box.x, box.y, box.width, box.height].map((n) => Math.round(n * 100) / 100) });
  }
  const resizes = window.__calls.filter(([key]) => key === "header.resize").map(([, size]) => size);
  const shell = document.querySelector("[data-glass]");
  const shellBox = shell?.getBoundingClientRect();
  const buttons = [...document.querySelectorAll("#root button")].map((button) => {
    const box = button.getBoundingClientRect();
    return { name: button.getAttribute("aria-label") ?? button.textContent.trim().slice(0, 30), box: [box.x, box.y, box.width, box.height].map((n) => Math.round(n * 100) / 100) };
  });
  return {
    requestedSize: resizes.at(-1) ?? null,
    regions,
    shell: shell ? { glass: shell.dataset.glass, box: [shellBox.x, shellBox.y, shellBox.width, shellBox.height].map((n) => Math.round(n * 100) / 100) } : null,
    buttons,
    text: document.querySelector("#root")?.innerText ?? "",
  };
}

function serve(dir) {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
  const server = http.createServer((request, response) => {
    const file = path.join(dir, decodeURIComponent(new URL(request.url, "http://x").pathname));
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const root = path.resolve(rendererDir);
const target = path.resolve(outDir, label);
fs.mkdirSync(target, { recursive: true });
const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const results = {};

for (const state of STATES) {
  results[state.name] = {};
  for (const [backgroundName, background] of Object.entries(BACKGROUNDS)) {
    const large = state.size === SETUP;
    const page = await browser.newPage({ viewport: state.size, deviceScaleFactor: large ? 1 : 2, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(fakeApi, { "settings.getTransparency": 55, "settings.getCredits": CREDITS, "listen.isWindowVisible": false, "listen.getStrandedSession": null, ...state.answers });
    await page.goto(`${base}/header/index.html`);
    await page.addStyleTag({ content: `html { ${background} }` });
    await page.waitForTimeout(400);
    for (const [channel, args] of state.events ?? []) await page.evaluate(([c, a]) => window.__emit(c, a), [channel, args]);
    await page.waitForTimeout(400);
    for (const selector of state.clicks ?? []) {
      await page.click(selector, { timeout: 3000 }).catch((error) => errors.push(`click ${selector}: ${error.message.split("\n")[0]}`));
      await page.waitForTimeout(600);
    }
    // The setup's parts come in one after another, up to 1.2s after it opens.
    await page.waitForTimeout(large ? 2200 : 900);
    if (state.hover) {
      await page.hover(state.hover, { timeout: 3000 }).catch((error) => errors.push(`hover ${state.hover}: ${error.message.split("\n")[0]}`));
      await page.waitForTimeout(1200);
    } else await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    const measured = await page.evaluate(measureInPage);
    const file = `${state.name}-${backgroundName}.${large ? "jpg" : "png"}`;
    await page.screenshot({ path: path.join(target, file), ...(large ? { type: "jpeg", quality: 82 } : {}) });
    results[state.name][backgroundName] = { ...measured, file, viewport: state.size, errors };
    await page.close();
  }
}

fs.writeFileSync(path.join(target, "measured.json"), JSON.stringify(results, null, 2));
await browser.close();
server.close();
for (const [name, byBackground] of Object.entries(results)) {
  const dark = byBackground.dark;
  console.log(
    `${label} ${name}: asks ${dark.requestedSize ? `${dark.requestedSize.width}x${dark.requestedSize.height}` : "nothing"} | shell ${dark.shell ? `${dark.shell.glass} ${dark.shell.box.join(",")}` : "none"} | regions ${dark.regions.map((r) => `${r.region}:${r.name}@${r.box.join(",")}`).join(" ; ")}${dark.errors.length ? ` | errors: ${dark.errors.join("; ")}` : ""}`,
  );
}
