// Renders the built desktop windows (out/renderer) in headless Chromium over a bright and a dark
// background, with a fake window.api, then saves a screenshot of each window and measures the
// glass of its outer shell (background, backdrop-filter, edge, shadow) and the computed style of
// every element inside it (to show the controls did not change).
//
//   node .scratch/kosmos-ui/glass-proof/measure.mjs <renderer dir> <label> <out dir>
//
// <renderer dir> is a built `out/renderer` (pnpm build:app). Run it once on dev ("before") and
// once on the branch ("after") into the same <out dir>, then `compare.mjs <out dir>`.
// No Electron: nothing opens on the screen.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const [rendererDir, label, outDir] = process.argv.slice(2);
if (!rendererDir || !label || !outDir) {
  console.error("usage: measure.mjs <renderer dir> <label> <out dir>");
  process.exit(2);
}

const USER = {
  isLoggedIn: true,
  currentUser: { uid: "proof-user", displayName: "Proof", email: null, plan: { name: "free" } },
};

// What every window.api call answers unless a window says otherwise.
const COMMON_ANSWERS = {
  "settings.getTransparency": 55,
  "settings.getCredits": { balance: 1200, grants: [{ source: "free", remaining: 1200, expiresAt: null }] },
  "listen.getAnalysisPreset": { presetId: null },
  "listen.listAnalysisPresets": [],
};

const ANSWER =
  "Here is a short answer with **bold** text, a list and `inline code`:\n\n- one point\n- two points\n\n```ts\nconst glass = 55;\n```";

// One entry per window: its page, its Electron size, how to find its outer shell before
// ticket 08 (after it, the shell carries data-glass), what main sends it, and what each
// window.api call answers.
const WINDOWS = [
  {
    name: "header",
    size: { width: 600, height: 50 },
    shell: ".rounded-capsule",
    shellPseudo: "::before",
    answers: { "auth.getCurrentUser": USER, "permissions.check": { microphone: "granted", screen: "granted", needsSetup: false } },
    events: [],
  },
  {
    name: "ask",
    size: { width: 750, height: 420 },
    shell: ".ask-glass",
    answers: {},
    events: [
      [
        "ask:state-update",
        { thread: [{ id: 1, question: "What did they say about the budget?", answer: { kind: "done", text: ANSWER, citations: [] } }], showTextInput: true },
      ],
    ],
  },
  {
    name: "listen",
    size: { width: 400, height: 320 },
    shell: ".listen-panel",
    answers: {},
    events: [
      ["listen:session-state-changed", { isActive: true, mode: "start" }],
      ["listen:stt-update", { speaker: "Them", text: "Can we move the launch to next week?", isPartial: false, isFinal: true, timestamp: 1 }],
      ["listen:stt-update", { speaker: "Me", text: "Yes, if the review is done by Friday.", isPartial: false, isFinal: true, timestamp: 2 }],
    ],
  },
  {
    name: "settings",
    size: { width: 240, height: 400 },
    shell: ".bg-black-a80",
    answers: { "auth.getCurrentUser": USER, "settings.getAppVersion": "0.0.0", "settings.getErrorReports": true },
    events: [["auth:user-state-changed", USER]],
  },
  {
    name: "plan",
    size: { width: 280, height: 160 },
    shell: ".bg-black-a90",
    answers: { "auth.getCurrentUser": USER },
    events: [["auth:user-state-changed", USER]],
  },
  {
    name: "recovery-toast",
    size: { width: 270, height: 125 },
    shell: ".bg-gray-18-a85",
    answers: {},
    events: [["recovery:show-toast", { id: "00000000-0000-4000-8000-000000000000", title: "Weekly sync", started_at: 1 }]],
  },
  {
    // Not in the ticket's list, but its shell moves to the glass too; shown while it loads.
    name: "screenshot",
    size: { width: 400, height: 300 },
    shell: "#root > div",
    answers: {},
    events: [],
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
  const call = (key) => (payload) => {
    if (key === "events.on") {
      const { channel, listener } = payload;
      if (!listeners.has(channel)) listeners.set(channel, new Set());
      listeners.get(channel).add(listener);
      return () => listeners.get(channel).delete(listener);
    }
    return Promise.resolve(answers[key]);
  };
  const feature = (name) => new Proxy({}, { get: (_, method) => (method === "then" ? undefined : call(`${name}.${String(method)}`)) });
  window.api = new Proxy({}, { get: (_, name) => feature(String(name)) });
  window.__emit = (channel, args) => {
    for (const listener of listeners.get(channel) ?? []) listener(args);
  };
}

const PROPS = [
  "color",
  "background-color",
  "background-image",
  "border-top-color",
  "border-top-width",
  "border-radius",
  "box-shadow",
  "backdrop-filter",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "opacity",
  "transition-duration",
];

function measureInPage({ shellSelector, shellPseudo, props }) {
  const shell = document.querySelector("[data-glass]") ?? document.querySelector(shellSelector);
  if (!shell) return null;
  const glassOn = shell.hasAttribute("data-glass") ? null : (shellPseudo ?? null);
  const style = getComputedStyle(shell, glassOn);
  const box = shell.getBoundingClientRect();
  const glass = {
    element: `${shell.tagName.toLowerCase()}${glassOn ?? ""}${shell.dataset.glass ? `[data-glass=${shell.dataset.glass}]` : ""}`,
    backgroundColor: style.backgroundColor,
    backdropFilter: style.backdropFilter,
    border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
    boxShadow: style.boxShadow,
    borderRadius: style.borderRadius,
    box: { x: box.x, y: box.y, width: box.width, height: box.height },
  };
  // Every element inside the shell, keyed by its tag path, with the look it computes.
  const inner = {};
  const walk = (element, keyPath) => {
    [...element.children].forEach((child, index) => {
      const key = `${keyPath}/${child.tagName.toLowerCase()}[${index}]`;
      const computed = getComputedStyle(child);
      inner[key] = Object.fromEntries(props.map((prop) => [prop, computed.getPropertyValue(prop)]));
      for (const pseudo of ["::before", "::after"]) {
        const ps = getComputedStyle(child, pseudo);
        if (ps.content && ps.content !== "none")
          inner[key + pseudo] = Object.fromEntries(props.map((prop) => [prop, ps.getPropertyValue(prop)]));
      }
      walk(child, key);
    });
  };
  walk(shell, "shell");
  return { glass, inner, rootFont: getComputedStyle(document.body).fontFamily };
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

for (const win of WINDOWS) {
  results[win.name] = {};
  for (const [backgroundName, background] of Object.entries(BACKGROUNDS)) {
    const page = await browser.newPage({ viewport: win.size, deviceScaleFactor: 2, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(fakeApi, { ...COMMON_ANSWERS, ...win.answers });
    await page.goto(`${base}/${win.name}/index.html`);
    await page.addStyleTag({ content: `html { ${background} }` });
    for (const [channel, args] of win.events) await page.evaluate(([c, a]) => window.__emit(c, a), [channel, args]);
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.fonts.ready);
    const measured = await page.evaluate(measureInPage, { shellSelector: win.shell, shellPseudo: win.shellPseudo, props: PROPS });
    await page.screenshot({ path: path.join(target, `${win.name}-${backgroundName}.png`) });
    results[win.name][backgroundName] = { ...measured, errors };
    await page.close();
  }
}

/* The transparency setting (ticket 13) only sets --glass-transparency on <html>: sweep it on one
   window of each level and read the fill each value gives. Builds without the glass skip it. */
const sweep = {};
for (const name of ["header", "settings"]) {
  const win = WINDOWS.find((candidate) => candidate.name === name);
  const page = await browser.newPage({ viewport: win.size });
  await page.addInitScript(fakeApi, { ...COMMON_ANSWERS, ...win.answers });
  await page.goto(`${base}/${win.name}/index.html`);
  await page.waitForTimeout(800);
  sweep[name] = {};
  for (const transparency of [0, 25, 55, 75, 100]) {
    sweep[name][transparency] = await page.evaluate((value) => {
      const shell = document.querySelector("[data-glass]");
      if (!shell) return null;
      document.documentElement.style.setProperty("--glass-transparency", String(value));
      const style = getComputedStyle(shell);
      return { background: style.backgroundColor, backdrop: style.backdropFilter, edge: style.border };
    }, transparency);
  }
  await page.close();
}
results.transparencySweep = sweep;

fs.writeFileSync(path.join(target, "measured.json"), JSON.stringify(results, null, 2));
await browser.close();
server.close();
for (const [name, byTransparency] of Object.entries(sweep))
  for (const [transparency, read] of Object.entries(byTransparency))
    if (read) console.log(`${label} sweep ${name} T=${transparency}: ${read.background} | ${read.backdrop} | ${read.edge}`);
for (const [name, byBackground] of Object.entries(results)) {
  if (name === "transparencySweep") continue;
  const glass = byBackground.dark?.glass;
  console.log(`${label} ${name}: ${glass ? `${glass.element} bg ${glass.backgroundColor} | ${glass.backdropFilter} | edge ${glass.border} | radius ${glass.borderRadius}` : "NO SHELL FOUND"}${byBackground.dark?.errors.length ? ` errors: ${byBackground.dark.errors.join("; ")}` : ""}`);
}
