// Ticket 11: builds index.html next to this file from the before and after renders of measure.mjs,
// each state over both backgrounds, with the matching catalog screenshot.
//
//   node .scratch/kosmos-ui/small-windows-proof/compare.mjs [catalog screenshots dir]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL(".", import.meta.url).pathname;
const shots = join(root, "shots");
const catalogSource =
  process.argv[2] ??
  "/Users/thaka/Desktop/Cursor/Whisper/WhisperV2-proto-desktop/prototypes/kosmos/screenshots/catalog";

const CATALOG = {
  "settings-signed-out": "57-settings-window-signed-out",
  "settings-signed-in": "57-settings-window-signed-in",
  "settings-signed-in-lower": "57-settings-window-switches-displays",
  "settings-picker-open": "57-settings-window-picker-free",
  "settings-picker-effort": "42-ai-picker",
  "settings-update-ready": "57-settings-window-no-credits-update",
  "plan-loading": "54-plan-window-loading",
  "plan-free": "54-plan-window-free",
  "plan-paid": "54-plan-window-pro",
  "plan-low": "21-credits-meter-dark",
  "plan-out": "54-plan-window-no-credits",
  "toast-shown": "55-recovery-toast-shown",
  "toast-resuming": "55-recovery-toast-resuming",
  "screenshot-loading": "56-screenshot-preview-loading",
  "screenshot-loaded": "56-screenshot-preview-loaded",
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

const escape = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const box = (b) => (b ? b.join(", ") : "none");
const shell = (m) => (m?.shell ? `${m.shell.glass} @ ${box(m.shell.box)}, radius ${m.shell.radius}` : "none");
const errors = (m) => (m?.errors?.length ? escape(m.errors.join("; ")) : "");

const states = [...new Set([...Object.keys(before), ...Object.keys(after)])];

const rows = states
  .map((state) => {
    const b = before[state]?.dark;
    const a = after[state]?.dark;
    return `<tr><td>${state}</td><td>${shell(b)}</td><td>${shell(a)}</td><td>${errors(b)}</td><td>${errors(a)}</td></tr>`;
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
      ? `<figure class="catalog"><figcaption>catalog ${catalog}</figcaption><img src="shots/catalog/${catalog}.jpg" loading="lazy"></figure>`
      : "";
    const cells = ["dark", "bright"]
      .flatMap((bg) => [
        `<figure><figcaption>before, ${bg}</figcaption>${image("before", state, bg)}</figure>`,
        `<figure><figcaption>after, ${bg}</figcaption>${image("after", state, bg)}</figure>`,
      ])
      .join("");
    return `<section id="${state}"><h2>${state}</h2><div class="row">${cells}</div>${catalogCell}</section>`;
  })
  .join("\n");

writeFileSync(
  join(root, "index.html"),
  `<!doctype html><html><head><meta charset="utf-8"><title>Small windows: before and after</title>
<style>
body{font:14px system-ui;margin:24px;background:#f4f4f5;color:#18181b}
table{border-collapse:collapse;font-size:12px;margin-bottom:32px}td,th{border:1px solid #d4d4d8;padding:4px 8px;vertical-align:top;text-align:start}
section{margin-bottom:40px}.row{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;margin-bottom:12px}
figure{margin:0}figcaption{font-size:12px;color:#52525b;margin-bottom:4px}img{border:1px solid #d4d4d8;zoom:0.5}
.catalog img{zoom:1;max-width:900px}.none{padding:24px;color:#71717a;border:1px dashed #a1a1aa}
</style></head><body>
<h1>Settings, Plan, recovery toast and Screenshot: before and after (ticket 11)</h1>
<p>Headless renders of the built windows (dev, then this branch) at each window's real size and 2x scale, over a bright and a dark background, with a fake <code>window.api</code>. Shell boxes are x, y, width, height on the dark render. The catalog picture is the Kosmos prototype of the same state, where there is one.</p>
<table><tr><th>state</th><th>shell before</th><th>shell after</th><th>notes before</th><th>notes after</th></tr>
${rows}
</table>
${sections}
</body></html>
`,
);
console.log(join(root, "index.html"));
