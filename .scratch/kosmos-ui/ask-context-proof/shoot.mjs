// Renders the built Ask window (out/renderer) in headless Chromium over a bright and a dark
// background, with a fake window.api, in the four states ticket 14 names, and saves a screenshot
// of each. Adapted from ../ask-listen-proof/shoot.mjs. The viewport takes the height the window
// asks main for (adjustWindowHeight), as the real window does.
//
//   pnpm build:app
//   node .scratch/kosmos-ui/ask-context-proof/shoot.mjs out/renderer shots .scratch/kosmos-ui/ask-context-proof
//
// No Electron: nothing opens on the screen.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const [rendererDir, label, outDir] = process.argv.slice(2);
if (!rendererDir || !label || !outDir) {
  console.error("usage: shoot.mjs <renderer dir> <label> <out dir>");
  process.exit(2);
}

const SONNET_HIGH = { model: "claude-sonnet-5-5", effort: "high" };

// The saved settings say Opus Low, so a chat that shows Sonnet High proves the chip reads the
// chat's own choice. Fable is not on the plan, so the picker shows its Upgrade button.
const AI = {
  kind: "loaded",
  settings: {
    ask: { model: "claude-opus-5-5", effort: "low" },
    listen: { model: "claude-haiku-5-5", effort: "low" },
    allowedModels: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
  },
};

const ANSWERS = {
  "settings.getTransparency": 55,
  "settings.getCredits": { balance: 1200, grants: [] },
  "settings.getAi": AI,
};

const done = (id, question, text) => ({
  id,
  question,
  answer: { kind: "done", text, citations: [] },
});
const askState = (thread, chat) => ["ask:state-update", { thread, showTextInput: true, chat }];
const chat = (contextUsed) => ({ ai: SONNET_HIGH, contextUsed });
const ONE = done(
  1,
  "What did they say about the budget?",
  "They want to keep the budget **flat** for the next quarter, and move the launch spend into Q3.",
);
const THREAD = [
  ONE,
  done(2, "And hiring?", "Hiring waits until the review is done, so not before May."),
  done(3, "Who signs off on the review?", "Maria does, on Friday."),
];

const showTooltip = async (page) => {
  await page.getByRole("button", { name: /of context used/ }).hover();
  await page.waitForTimeout(900);
};

const STATES = [
  { name: "1-normal", events: [askState([ONE], chat(0.12))] },
  { name: "1-normal-tooltip", events: [askState([ONE], chat(0.12))], after: showTooltip },
  { name: "2-near-full", events: [askState([ONE], chat(0.86))], after: showTooltip },
  { name: "3-after-compaction", events: [askState(THREAD, chat(0.04))], after: showTooltip },
  {
    name: "4-picker-open",
    events: [askState([], null)],
    after: async (page) => {
      await page.getByRole("button", { name: /Opus 5\.5/ }).click();
      await page.waitForTimeout(400);
    },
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
  window.__heights = [];
  const call = (key) => (payload) => {
    if (key === "events.on") {
      const { channel, listener } = payload;
      if (!listeners.has(channel)) listeners.set(channel, new Set());
      listeners.get(channel).add(listener);
      return () => listeners.get(channel).delete(listener);
    }
    if (key.endsWith(".adjustWindowHeight")) window.__heights.push(payload.height);
    return Promise.resolve(answers[key]);
  };
  const feature = (name) =>
    new Proxy({}, { get: (_, method) => (method === "then" ? undefined : call(`${name}.${String(method)}`)) });
  window.api = new Proxy({}, { get: (_, name) => feature(String(name)) });
  window.__emit = (channel, args) => {
    for (const listener of listeners.get(channel) ?? []) listener(args);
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

const fitHeight = async (page) => {
  const asked = (await page.evaluate(() => window.__heights)).at(-1);
  if (typeof asked === "number" && asked !== page.viewportSize().height) {
    await page.setViewportSize({ width: 750, height: Math.round(asked) });
    await page.waitForTimeout(400);
  }
};

const root = path.resolve(rendererDir);
const target = path.resolve(outDir, label);
fs.mkdirSync(target, { recursive: true });
const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const report = {};

for (const state of STATES) {
  for (const [backgroundName, background] of Object.entries(BACKGROUNDS)) {
    const page = await browser.newPage({ viewport: { width: 750, height: 200 }, deviceScaleFactor: 2 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(fakeApi, ANSWERS);
    await page.goto(`${base}/ask/index.html`);
    await page.addStyleTag({ content: `html { ${background} }` });
    await page.waitForTimeout(300);
    for (const [channel, args] of state.events) await page.evaluate(([c, a]) => window.__emit(c, a), [channel, args]);
    await page.waitForTimeout(600);
    await fitHeight(page);
    if (state.after) {
      await state.after(page);
      await fitHeight(page);
    }
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(target, `${state.name}-${backgroundName}.png`) });
    report[`${state.name}-${backgroundName}`] = { height: page.viewportSize().height, errors };
    await page.close();
  }
}

fs.writeFileSync(path.join(target, "report.json"), JSON.stringify(report, null, 2));
await browser.close();
server.close();
for (const [name, entry] of Object.entries(report))
  console.log(`${label} ${name}: ${entry.height}px${entry.errors.length ? ` errors: ${entry.errors.join("; ")}` : ""}`);
