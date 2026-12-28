// Ticket 13: renders the built header, Ask and Settings windows (out/renderer) in headless Chromium
// at Transparency 0, 55 and 100, over a bright and a dark background, with a fake window.api (from
// ticket 11's small-windows-proof/measure.mjs). Each shot is taken twice:
//   blur:    the page draws the background, so the glass's backdrop-filter blurs it (what a
//            browser shows);
//   no-blur: the same with backdrop-filter off. In the real app the window is transparent and
//            Electron's backdrop-filter blurs only what the page draws, never the desktop behind
//            it (packages/ui/DESIGN.md, Desktop), so this is the closer picture of what the owner sees.
// It also proves the live path: a "drag" state presses End on the Settings slider; the fake main
// answers settings.setTransparency by broadcasting settings:transparency-changed, as main does.
//
//   node .scratch/kosmos-ui/transparency-proof/measure.mjs <renderer dir> <out dir>
//
// Then `sheet.mjs <out dir>` writes one contact sheet per window. No Electron: nothing opens.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const [rendererDir, outDir] = process.argv.slice(2);
if (!rendererDir || !outDir) {
  console.error("usage: measure.mjs <renderer dir> <out dir>");
  process.exit(2);
}

const SIGNED_IN = { isLoggedIn: true, currentUser: { uid: "proof-user", displayName: "Proof", email: "proof@example.com", plan: { name: "pro" } } };
const RENEWS = "2027-01-01T00:00:00.000Z";
const COMMON = {
  "auth.getCurrentUser": SIGNED_IN,
  "permissions.check": { microphone: "granted", screen: "granted", needsSetup: false },
  "settings.getAppVersion": "1.4.0",
  "settings.getErrorReports": true,
  "settings.getContentProtectionStatus": true,
  "settings.getCredits": { balance: 800, grants: [{ source: "plan", remaining: 600, expiresAt: RENEWS }, { source: "pack", remaining: 200, expiresAt: null }] },
  "settings.getAi": {
    kind: "loaded",
    settings: { ask: { model: "claude-sonnet-5-5", effort: "medium" }, listen: { model: "claude-sonnet-5-5", effort: "medium" }, allowedModels: ["claude-sonnet-5-5"] },
  },
  "settings.getDisplays": {
    currentDisplayId: 1,
    displays: [{ id: 1, name: "Built-in Retina Display", isPrimary: true, bounds: { x: 0, y: 0, width: 1512, height: 982 }, workArea: { x: 0, y: 25, width: 1512, height: 957 }, scaleFactor: 2 }],
  },
};

const ANSWER = [
  "They want to keep the budget **flat** for the next quarter, and move the launch spend into Q3.",
  "",
  "- Marketing keeps its current share",
  "- Hiring waits until the `review` is done",
].join("\n");
const ASK_STATE = [
  "ask:state-update",
  { thread: [{ id: 1, question: "What did they say about the budget?", answer: { kind: "done", text: ANSWER, citations: [] } }], showTextInput: true, chat: { ai: { model: "claude-sonnet-5-5", effort: "medium" }, contextUsed: 0.3 } },
];

const WINDOWS = {
  header: { size: { width: 600, height: 50 } },
  ask: { size: { width: 750, height: 300 }, events: [ASK_STATE] },
  settings: { size: { width: 240, height: 400 }, scroll: "input[type=range]" },
};
const VALUES = [0, 55, 100];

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
const NO_BLUR = `[data-glass] { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }`;

function fakeApi(answers) {
  const listeners = new Map();
  window.__calls = [];
  const emit = (channel, args) => {
    for (const listener of listeners.get(channel) ?? []) listener(args);
  };
  const call = (key) => (payload) => {
    if (key === "events.on") {
      const { channel, listener } = payload;
      if (!listeners.has(channel)) listeners.set(channel, new Set());
      listeners.get(channel).add(listener);
      return () => listeners.get(channel).delete(listener);
    }
    window.__calls.push([key, payload ?? null]);
    if (key === "settings.setTransparency") {
      setTimeout(() => emit("settings:transparency-changed", payload.transparency), 0);
      return Promise.resolve(payload.transparency);
    }
    return Promise.resolve(answers[key]);
  };
  const feature = (name) => new Proxy({}, { get: (_, method) => (method === "then" ? undefined : call(`${name}.${String(method)}`)) });
  window.api = new Proxy({}, { get: (_, name) => (name === "env" ? { API_BASE_URL: "https://example.invalid" } : feature(String(name))) });
  window.__emit = emit;
}

function measureInPage() {
  const shell = document.querySelector("[data-glass]");
  const style = shell ? getComputedStyle(shell) : null;
  const slider = document.querySelector("input[type=range]");
  return {
    variable: getComputedStyle(document.documentElement).getPropertyValue("--glass-transparency").trim(),
    glass: shell?.dataset.glass ?? null,
    background: style?.backgroundColor ?? null,
    backdrop: style?.backdropFilter ?? null,
    slider: slider ? { value: slider.value, text: slider.getAttribute("aria-valuetext") } : null,
    sets: window.__calls.filter(([key]) => key === "settings.setTransparency").map(([, payload]) => payload.transparency),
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
const target = path.resolve(outDir, "shots");
fs.mkdirSync(target, { recursive: true });
const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();

async function open({ window: name, value, background, blur }) {
  const spec = WINDOWS[name];
  const page = await browser.newPage({ viewport: spec.size, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(fakeApi, { ...COMMON, "settings.getTransparency": value });
  await page.goto(`${base}/${name}/index.html`);
  await page.addStyleTag({ content: `html { ${BACKGROUNDS[background]} }` });
  if (!blur) await page.addStyleTag({ content: NO_BLUR });
  await page.waitForTimeout(400);
  for (const [channel, args] of spec.events ?? []) await page.evaluate(([c, a]) => window.__emit(c, a), [channel, args]);
  await page.waitForTimeout(400);
  if (spec.scroll) await page.evaluate((selector) => document.querySelector(selector)?.scrollIntoView({ block: "center" }), spec.scroll);
  await page.mouse.move(1, 1);
  await page.waitForTimeout(500);
  await page.evaluate(() => document.fonts.ready);
  return { page, errors };
}

const results = {};
for (const name of Object.keys(WINDOWS)) {
  for (const value of VALUES) {
    for (const background of Object.keys(BACKGROUNDS)) {
      for (const blur of [true, false]) {
        const { page, errors } = await open({ window: name, value, background, blur });
        const file = `${name}-${value}-${background}-${blur ? "blur" : "no-blur"}.png`;
        await page.screenshot({ path: path.join(target, file) });
        results[file] = { ...(await page.evaluate(measureInPage)), errors };
        await page.close();
      }
    }
  }
}

/* The live path: Settings opens at 55, a person presses End on the slider, the fake main saves and
   broadcasts, and the window's glass follows. */
for (const background of Object.keys(BACKGROUNDS)) {
  const { page, errors } = await open({ window: "settings", value: 55, background, blur: false });
  const before = await page.evaluate(measureInPage);
  await page.focus("input[type=range]");
  await page.keyboard.press("End");
  await page.waitForTimeout(500);
  const file = `settings-drag-55-to-100-${background}-no-blur.png`;
  await page.screenshot({ path: path.join(target, file) });
  results[file] = { before, after: await page.evaluate(measureInPage), errors };
  await page.close();
}

fs.writeFileSync(path.join(outDir, "measured.json"), JSON.stringify(results, null, 2));
await browser.close();
server.close();
for (const [file, entry] of Object.entries(results)) {
  const shown = entry.after ?? entry;
  console.log(
    `${file}: --glass-transparency=${shown.variable} ${shown.glass} bg=${shown.background}${shown.slider ? ` slider=${shown.slider.value}` : ""}${shown.sets?.length ? ` sets=${shown.sets.join(",")}` : ""}${entry.errors.length ? ` errors: ${entry.errors.join("; ")}` : ""}`,
  );
}
