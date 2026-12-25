// Ticket 11: renders the built Settings, Plan, recovery toast and Screenshot windows (out/renderer)
// in headless Chromium, in each state they can show, over a bright and a dark background, at each
// window's real size, with a fake window.api. Saves a screenshot of each state and what the page
// shows (shell glass and box, buttons, text).
//
//   node .scratch/kosmos-ui/small-windows-proof/measure.mjs <renderer dir> <label> <out dir>
//
// Run once on dev ("before") and once on the branch ("after") into the same <out dir>, then
// `compare.mjs`. No Electron: nothing opens on the screen.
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
const RENEWS = "2027-01-01T00:00:00.000Z";
const user = (plan) => ({ isLoggedIn: true, currentUser: { uid: "proof-user", displayName: "Proof", email: "proof@example.com", plan: { name: plan } } });
const SIGNED_OUT = { isLoggedIn: false, currentUser: null };
const credits = (grants) => ({ balance: grants.reduce((sum, grant) => sum + grant.remaining, 0), grants });
const planGrant = (remaining) => ({ source: "plan", remaining, expiresAt: RENEWS });
const freeGrant = (remaining) => ({ source: "free", remaining, expiresAt: null });
const packGrant = (remaining) => ({ source: "pack", remaining, expiresAt: null });
const ai = (allowedModels) => ({
  kind: "loaded",
  settings: { ask: { model: "claude-sonnet-5-5", effort: "medium" }, listen: { model: "claude-sonnet-5-5", effort: "medium" }, allowedModels },
});
const DISPLAYS = {
  currentDisplayId: 1,
  displays: [
    { id: 1, name: "Built-in Retina Display", isPrimary: true, bounds: { x: 0, y: 0, width: 1512, height: 982 }, workArea: { x: 0, y: 25, width: 1512, height: 957 }, scaleFactor: 2 },
    { id: 2, name: "Studio Display", isPrimary: false, bounds: { x: 1512, y: 0, width: 2560, height: 1440 }, workArea: { x: 1512, y: 25, width: 2560, height: 1415 }, scaleFactor: 2 },
  ],
};
const SETTINGS_ANSWERS = {
  "settings.getAppVersion": "1.4.0",
  "settings.getErrorReports": true,
  "settings.getContentProtectionStatus": true,
  "settings.getDisplays": DISPLAYS,
  "settings.getAi": ai(["claude-sonnet-5-5", "claude-haiku-5-5"]),
};

const SIZES = {
  settings: { width: 240, height: 400 },
  plan: { width: 280, height: 160 },
  "recovery-toast": { width: 270, height: 125 },
  screenshot: { width: 400, height: 300 },
};

/* One entry per state: the window, what window.api answers, the events main sends, and the clicks
   a person makes, in order. `scroll` scrolls an element to the top of the Settings window, or `end` scrolls it to the bottom. */
const STATES = [
  { name: "settings-signed-out", window: "settings", answers: { "auth.getCurrentUser": SIGNED_OUT } },
  { name: "settings-signed-in", window: "settings", answers: { "auth.getCurrentUser": user("pro"), "settings.getCredits": credits([planGrant(600), packGrant(200)]) } },
  {
    name: "settings-signed-in-lower",
    window: "settings",
    answers: { "auth.getCurrentUser": user("pro"), "settings.getCredits": credits([planGrant(600), packGrant(200)]) },
    scroll: "end",
  },
  {
    name: "settings-picker-open",
    window: "settings",
    answers: { "auth.getCurrentUser": user("free"), "settings.getCredits": credits([freeGrant(30)]) },
    clicks: ["button[aria-expanded]"],
    scroll: "[role=radiogroup]",
  },
  {
    name: "settings-picker-effort",
    window: "settings",
    answers: { "auth.getCurrentUser": user("free"), "settings.getCredits": credits([freeGrant(30)]) },
    clicks: ["button[aria-expanded]"],
    scroll: "[id$=-effort-label]",
  },
  {
    name: "settings-update-ready",
    window: "settings",
    answers: { "auth.getCurrentUser": user("pro"), "settings.getCredits": credits([planGrant(0)]) },
    events: [["app:update-downloaded", { version: "1.5.0" }]],
    scroll: "end",
  },
  { name: "plan-loading", window: "plan", answers: { "auth.getCurrentUser": PENDING, "settings.getCredits": PENDING } },
  { name: "plan-free", window: "plan", answers: { "auth.getCurrentUser": user("free"), "settings.getCredits": credits([freeGrant(30)]) } },
  { name: "plan-paid", window: "plan", answers: { "auth.getCurrentUser": user("pro"), "settings.getCredits": credits([planGrant(600), packGrant(200)]) } },
  { name: "plan-low", window: "plan", answers: { "auth.getCurrentUser": user("pro"), "settings.getCredits": credits([planGrant(120)]) } },
  { name: "plan-out", window: "plan", answers: { "auth.getCurrentUser": user("pro"), "settings.getCredits": credits([planGrant(0)]) } },
  {
    name: "plan-checkout-pending",
    window: "plan",
    answers: { "auth.getCurrentUser": user("free"), "settings.getCredits": credits([freeGrant(30)]), "app.openExternal": PENDING },
    clicks: ["button:has-text('Buy Credits')"],
  },
  { name: "toast-shown", window: "recovery-toast", events: [["recovery:show-toast", { id: "proof-session", title: "Weekly product sync", started_at: 1767225600000 }]] },
  {
    name: "toast-resuming",
    window: "recovery-toast",
    answers: { "recovery.handleAction": PENDING },
    events: [["recovery:show-toast", { id: "proof-session", title: "Weekly product sync", started_at: 1767225600000 }]],
    clicks: ["button:has-text('Resume')"],
  },
  { name: "screenshot-loading", window: "screenshot" },
  { name: "screenshot-loaded", window: "screenshot", events: [["screenshot:data", "__IMAGE__"]] },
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

function measureInPage() {
  const round = (b) => [b.x, b.y, b.width, b.height].map((n) => Math.round(n * 100) / 100);
  const shell = document.querySelector("[data-glass]");
  const buttons = [...document.querySelectorAll("#root button")].map((button) => ({
    name: button.getAttribute("aria-label") ?? button.textContent.trim().slice(0, 30),
    box: round(button.getBoundingClientRect()),
  }));
  return {
    shell: shell ? { glass: shell.dataset.glass, box: round(shell.getBoundingClientRect()), radius: getComputedStyle(shell).borderRadius } : null,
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

/* The picture the Screenshot window shows: a made-up page, drawn here so the proof needs no file. */
const imagePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await imagePage.setContent(
  `<body style="margin:0;font:28px system-ui;background:#fff"><div style="height:80px;background:#1d4ed8;color:#fff;padding:20px 32px">Quarterly planning</div><div style="padding:32px;display:grid;grid-template-columns:1fr 1fr;gap:24px"><div style="height:240px;background:#fde68a;border-radius:16px"></div><div style="height:240px;background:#bbf7d0;border-radius:16px"></div><p>Agenda: roadmap, hiring, launch dates.</p></div></body>`,
);
const IMAGE = (await imagePage.screenshot({ type: "jpeg", quality: 70 })).toString("base64");
await imagePage.close();

const results = {};
for (const state of STATES) {
  results[state.name] = {};
  for (const [backgroundName, background] of Object.entries(BACKGROUNDS)) {
    const page = await browser.newPage({ viewport: SIZES[state.window], deviceScaleFactor: 2, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const answers = state.window === "settings" ? { ...SETTINGS_ANSWERS, ...state.answers } : (state.answers ?? {});
    await page.addInitScript(fakeApi, { "settings.getTransparency": 55, ...answers });
    await page.goto(`${base}/${state.window}/index.html`);
    await page.addStyleTag({ content: `html { ${background} }` });
    await page.waitForTimeout(400);
    for (const [channel, args] of state.events ?? []) {
      await page.evaluate(([c, a]) => window.__emit(c, a), [channel, args === "__IMAGE__" ? IMAGE : args]);
    }
    await page.waitForTimeout(400);
    for (const selector of state.clicks ?? []) {
      await page.click(selector, { timeout: 3000 }).catch((error) => errors.push(`click ${selector}: ${error.message.split("\n")[0]}`));
      await page.waitForTimeout(400);
    }
    await page.mouse.move(1, 1);
    if (state.scroll) {
      const found = await page.evaluate((selector) => {
        if (selector === "end") {
          for (const element of document.querySelectorAll("*")) {
            if (element.scrollHeight > element.clientHeight) element.scrollTop = element.scrollHeight;
          }
          return true;
        }
        const element = document.querySelector(selector);
        element?.scrollIntoView({ block: "start" });
        return Boolean(element);
      }, state.scroll);
      if (!found) errors.push(`scroll ${state.scroll}: not found`);
    }
    await page.waitForTimeout(900);
    await page.evaluate(() => document.fonts.ready);
    const measured = await page.evaluate(measureInPage);
    const file = `${state.name}-${backgroundName}.png`;
    await page.screenshot({ path: path.join(target, file) });
    results[state.name][backgroundName] = { ...measured, file, viewport: SIZES[state.window], errors };
    await page.close();
  }
}

fs.writeFileSync(path.join(target, "measured.json"), JSON.stringify(results, null, 2));
await browser.close();
server.close();
for (const [name, byBackground] of Object.entries(results)) {
  const dark = byBackground.dark;
  console.log(
    `${label} ${name}: shell ${dark.shell ? `${dark.shell.glass} ${dark.shell.box.join(",")} r=${dark.shell.radius}` : "none"} | ${dark.text.replaceAll("\n", " / ").slice(0, 140)}${dark.errors.length ? ` | errors: ${dark.errors.join("; ")}` : ""}`,
  );
}
