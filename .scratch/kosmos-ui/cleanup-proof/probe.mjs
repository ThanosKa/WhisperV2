// Renders the built Ask and Listen windows (out/renderer) in headless Chromium over a bright and
// a dark background, with a fake window.api, in each state ticket 10 names, and saves a
// screenshot of each. The viewport takes the height the window asks main for
// (adjustWindowHeight), as the real window does.
//
//   node .scratch/kosmos-ui/ask-listen-proof/shoot.mjs <renderer dir> <label> <out dir>
//
// Run it once on dev ("before") and once on the branch ("after") into the same <out dir>, then
// `page.mjs <out dir>` writes the before/after page. No Electron: nothing opens on the screen.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const [rendererDir, label, outDir] = process.argv.slice(2);
if (!rendererDir) {
  console.error("usage: shoot.mjs <renderer dir> <label> <out dir>");
  process.exit(2);
}

const PRESETS = [
  { id: "sales", title: "Sales call", prompt: "", append_text: "" },
  { id: "interview", title: "Job interview", prompt: "", append_text: "" },
  { id: "standup", title: "Team standup", prompt: "", append_text: "" },
  { id: "support", title: "Customer support", prompt: "", append_text: "" },
  { id: "lecture", title: "Lecture notes", prompt: "", append_text: "" },
  { id: "pitch", title: "Investor pitch", prompt: "", append_text: "" },
  { id: "oneonone", title: "One-on-one", prompt: "", append_text: "" },
];

const AI = {
  kind: "loaded",
  settings: {
    ask: { model: "claude-sonnet-5-5", effort: "medium" },
    listen: { model: "claude-haiku-5-5", effort: "low" },
    allowedModels: ["claude-sonnet-5-5", "claude-haiku-5-5"],
  },
};

const COMMON_ANSWERS = {
  "settings.getTransparency": 55,
  "settings.getCredits": { balance: 1200, grants: [] },
  "settings.getAi": AI,
  "listen.getAnalysisPreset": { presetId: "sales" },
  "listen.listAnalysisPresets": PRESETS,
};

const QUESTION = "What did they say about the budget?";
const PARTIAL =
  "They want to keep the budget **flat** for the next quarter, and move the";
const ANSWER = [
  "They want to keep the budget **flat** for the next quarter, and move the launch spend into Q3.",
  "",
  "- Marketing keeps its current share",
  "- Hiring waits until the `review` is done",
  "",
  "```ts",
  "const budget = { q2: 'flat', q3: 'launch' };",
  "```",
  "",
  "| Team | Change |",
  "| --- | --- |",
  "| Marketing | none |",
  "| Hiring | paused |",
].join("\n");
const CITATIONS = [
  { url: "https://example.com/budget-memo", title: "Budget memo" },
];

const turn = (answer) => ({ id: 1, question: QUESTION, answer });
const askState = (thread) => [
  "ask:state-update",
  {
    thread,
    showTextInput: true,
    // Since ticket 14 the state carries the open chat (its model, effort and context used).
    chat: thread.length > 0 ? { ai: AI.settings.ask, contextUsed: 0.12 } : null,
  },
];

const LINES = [
  ["Them", "Can we move the launch to next week?"],
  ["Me", "Yes, if the review is done by Friday."],
  [
    "Them",
    "Then marketing needs the final copy on Wednesday, otherwise the emails slip again.",
  ],
  ["Me", "I'll send it Tuesday night."],
  ["Them", "Great. And the budget stays flat?"],
];
const sttLines = LINES.map(([speaker, text], index) => [
  "listen:stt-update",
  { speaker, text, isPartial: false, isFinal: true, timestamp: index + 1 },
]);

const INSIGHT = {
  presetId: "sales",
  summary: [
    "Launch moves to next week if the review is done by Friday",
    "Marketing needs the final copy by Wednesday",
    "Budget stays flat for the quarter",
  ],
  actions: ["Send the final copy Tuesday night"],
  followUps: ["Who signs off on the review?"],
};

// One entry per state: the window, its width and starting height, what main sends, and what
// the test clicks after that.
const STATES = [
  { name: "ask-empty", window: "ask", size: { width: 750, height: 120 }, events: [askState([])] },
  {
    name: "ask-asking",
    window: "ask",
    size: { width: 750, height: 200 },
    events: [askState([turn({ kind: "waiting" })])],
  },
  {
    name: "ask-streaming",
    window: "ask",
    size: { width: 750, height: 300 },
    events: [
      askState([
        turn({
          kind: "streaming",
          text: PARTIAL,
          citations: [],
          activity: null,
        }),
      ]),
    ],
  },
  {
    name: "ask-answered",
    window: "ask",
    size: { width: 750, height: 500 },
    events: [
      askState([turn({ kind: "done", text: ANSWER, citations: CITATIONS })]),
    ],
  },
  {
    name: "ask-error",
    window: "ask",
    size: { width: 750, height: 260 },
    events: [
      askState([
        turn({
          kind: "failed",
          text: "",
          citations: [],
          code: "out_of_credits",
          error: "out of credits",
        }),
      ]),
    ],
  },
  {
    name: "listen-transcript",
    window: "listen",
    size: { width: 400, height: 320 },
    events: [
      ["listen:session-state-changed", { isActive: true, mode: "start" }],
      ...sttLines,
    ],
    after: async (page) => {
      await page.getByRole("button", { name: /Show Transcript/ }).evaluate((button) => button.click());
    },
  },
  {
    name: "listen-summary",
    window: "listen",
    size: { width: 400, height: 320 },
    events: [
      ["listen:session-state-changed", { isActive: true, mode: "start" }],
      ...sttLines,
      ["listen:session-state-changed", { isActive: false, mode: "stop" }],
      ["listen:insights", INSIGHT],
    ],
  },
  {
    name: "listen-notice",
    window: "listen",
    size: { width: 400, height: 250 },
    events: [["listen:analysis-failed", "out_of_credits"]],
  },
  {
    // The window at its smallest height, with the preset list open.
    name: "listen-presets",
    window: "listen",
    size: { width: 400, height: 250 },
    fixed: true,
    events: [],
    after: async (page) => {
      const kosmos = page.locator("[role=combobox]:not(select)");
      if ((await kosmos.count()) > 0) await kosmos.first().click();
      else await page.locator("select").first().focus();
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
    if (key.endsWith(".adjustWindowHeight")) { window.__heights.push(payload.height); const v = document.querySelector("div.block.w-full"); window.__snaps = window.__snaps ?? []; window.__snaps.push([payload.height, v?.scrollHeight, ...[...(v?.querySelectorAll("*") ?? [])].slice(0, 40).map((el) => el.tagName + ":" + Math.round(el.getBoundingClientRect().height*10)/10 + ":" + getComputedStyle(el).lineHeight + ":" + (el.children.length ? "" : (el.textContent ?? "").slice(0, 20)))].join(" | ")); }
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


const root = path.resolve(rendererDir);
const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const wanted = (label ?? "listen-summary,ask-error").split(",");
for (const state of STATES.filter((s) => wanted.includes(s.name))) {
  const page = await browser.newPage({ viewport: state.size, deviceScaleFactor: 2 });
  await page.addInitScript(fakeApi, COMMON_ANSWERS);
  await page.goto(`${base}/${state.window}/index.html`);
  await page.waitForTimeout(300);
  for (const [channel, args] of state.events) await page.evaluate(([c, a]) => window.__emit(c, a), [channel, args]);
  await page.waitForTimeout(600);
  if (state.after) await state.after(page);
  await page.waitForTimeout(600);
  const info = await page.evaluate((sel) => {
    const pick = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return `${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).slice(0, 80)} ${Math.round(r.width*10)/10}x${Math.round(r.height*10)/10}@${Math.round(r.x)},${Math.round(r.y)} display=${cs.display} box=${cs.boxSizing} lh=${cs.lineHeight} pad=${cs.padding} bw=${cs.borderWidth}`;
    };
    const glyph = document.querySelector("span[aria-hidden].relative.grid");
    const out = { snaps: window.__snaps, heights: window.__heights, glyph: pick(glyph), svg: pick(glyph?.querySelector("svg")), button: pick(glyph?.closest("button")) };
    out.htmlLH = getComputedStyle(document.documentElement).lineHeight;
    out.htmlFont = getComputedStyle(document.documentElement).fontFamily;
    out.bodyFont = getComputedStyle(document.body).fontFamily;
    out.rootH = document.getElementById("root").getBoundingClientRect().height;
    const view = document.querySelector("div.block.w-full"); out.view = view ? view.scrollHeight : null; out.blocks = [...(view ?? document).querySelectorAll("*")].slice(0, 400).map((el) => {
      const r = el.getBoundingClientRect();
      const c = getComputedStyle(el); return `${el.tagName.toLowerCase()} h=${Math.round(r.height*10)/10} m=${c.margin} p=${c.padding} lh=${c.lineHeight} ${String(el.className.baseVal ?? el.className).slice(0, 60)}`;
    });
    return out;
  });
  console.log(JSON.stringify({ state: state.name, ...info }, null, 1));
  await page.close();
}
await browser.close();
server.close();
