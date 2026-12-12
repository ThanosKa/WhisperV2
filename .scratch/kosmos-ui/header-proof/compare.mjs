import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL(".", import.meta.url).pathname;
const shots = join(root, "shots");
const catalogSource =
  process.argv[2] ??
  "/Users/thaka/Desktop/Cursor/Whisper/WhisperV2-proto-desktop/prototypes/kosmos/screenshots/catalog";

const CATALOG = {
  "main-before-session": "49-control-bar",
  "main-toggling": "49-control-bar-toggling",
  "main-in-session": "49-control-bar-in-session",
  "main-paused": "49-control-bar-paused",
  "main-after-session": "49-control-bar-after-session",
  "signin-idle": "48-first-run-signin",
  "signin-waiting": "48-first-run-signin-waiting",
  "setup-not-asked": "48-first-run-permissions",
  "setup-denied": "48-first-run-permissions-denied",
  "setup-one-granted": "48-first-run-permissions-granted",
  "setup-ready": "48-first-run-ready",
  "setup-commands": "48-first-run-commands",
};

const before = JSON.parse(readFileSync(join(shots, "before", "measured.json"), "utf8"));
const after = JSON.parse(readFileSync(join(shots, "after", "measured.json"), "utf8"));

mkdirSync(join(shots, "catalog"), { recursive: true });
for (const name of new Set(Object.values(CATALOG))) {
  const out = join(shots, "catalog", `${name}.jpg`);
  const src = join(catalogSource, `${name}.png`);
  if (existsSync(out) || !existsSync(src)) continue;
  execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "70", "-Z", "1400", src, "--out", out], {
    stdio: "ignore",
  });
}

const escape = (text) =>
  String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const box = (b) => (b ? b.map((n) => Math.round(n * 100) / 100).join(", ") : "none");
const regions = (m) =>
  m ? m.regions.map((r) => `${r.region} ${escape(r.name.slice(0, 18))} @ ${box(r.box)}`).join("<br>") : "not rendered";
const size = (m) => (m ? `${m.requestedSize.width}×${m.requestedSize.height}` : "none");

const states = [...new Set([...Object.keys(before), ...Object.keys(after)])];

const rows = states
  .map((state) => {
    const b = before[state]?.dark;
    const a = after[state]?.dark;
    return `<tr><td>${state}</td><td>${size(b)}</td><td>${size(a)}</td><td>${box(b?.shell?.box)}</td><td>${box(a?.shell?.box)}</td><td>${regions(b)}</td><td>${regions(a)}</td></tr>`;
  })
  .join("\n");

const image = (side, state, bg) => {
  const file = (side === "before" ? before : after)[state]?.[bg]?.file;
  return file ? `<img src="shots/${side}/${file}" loading="lazy">` : `<div class="none">no ${side} state</div>`;
};

const sections = states
  .map((state) => {
    const catalog = CATALOG[state];
    const catalogCell = catalog
      ? `<figure><figcaption>catalog ${catalog}</figcaption><img src="shots/catalog/${catalog}.jpg" loading="lazy"></figure>`
      : "";
    const pairs = ["dark", "bright"]
      .map(
        (bg) =>
          `<div class="pair"><figure><figcaption>before, ${bg}</figcaption>${image("before", state, bg)}</figure><figure><figcaption>after, ${bg}</figcaption>${image("after", state, bg)}</figure></div>`,
      )
      .join("");
    return `<section><h2>${state}</h2>${pairs}${catalogCell}</section>`;
  })
  .join("\n");

writeFileSync(
  join(root, "index.html"),
  `<!doctype html><html><head><meta charset="utf-8"><title>Header and setup: before and after</title>
<style>
body{font:14px system-ui;margin:24px;background:#f4f4f5;color:#18181b}
table{border-collapse:collapse;font-size:12px;margin-bottom:32px}td,th{border:1px solid #d4d4d8;padding:4px 8px;vertical-align:top;text-align:start}
section{margin-bottom:40px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:12px}
figure{margin:0}figcaption{font-size:12px;color:#52525b;margin-bottom:4px}img{max-width:100%;border:1px solid #d4d4d8}
section>figure img{max-width:900px}.none{padding:24px;color:#71717a;border:1px dashed #a1a1aa}
</style></head><body>
<h1>Header and first-run setup: before and after (ticket 09)</h1>
<p>Headless renders of the built header window over a bright and a dark background. Sizes are what the window asks main for; regions are the <code>-webkit-app-region</code> boxes (x, y, width, height), measured on the dark render.</p>
<table><tr><th>state</th><th>size before</th><th>size after</th><th>shell before</th><th>shell after</th><th>regions before</th><th>regions after</th></tr>
${rows}
</table>
${sections}
</body></html>
`,
);
console.log(join(root, "index.html"));
