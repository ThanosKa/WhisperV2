// Writes shots/index.html: every state from shoot.mjs, before (dev) beside after (this branch).
// Usage: node page.mjs <shots dir>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("usage: node page.mjs <shots dir>");

const report = (side) => JSON.parse(readFileSync(join(dir, side, "report.json"), "utf8"));
const before = report("before");
const after = report("after");

const states = Object.keys(after).map((key) => key.replace(/-(bright|dark)$/, ""));
const unique = [...new Set(states)];

const figure = (side, key, data) => {
  const shot = data[key];
  const note = shot ? `${shot.height}px tall${shot.errors.length ? `, errors: ${shot.errors.join("; ")}` : ""}` : "missing";
  return `<figure><img src="${side}/${key}.png"><figcaption>${side}, ${note}</figcaption></figure>`;
};

const sections = unique
  .map((state) => {
    const rows = ["bright", "dark"]
      .map((bg) => `<h3>${bg}</h3><div class="pair">${figure("before", `${state}-${bg}`, before)}${figure("after", `${state}-${bg}`, after)}</div>`)
      .join("");
    return `<section><h2>${state}</h2>${rows}</section>`;
  })
  .join("\n");

writeFileSync(
  join(dir, "index.html"),
  `<!doctype html><meta charset="utf-8"><title>Ask and Listen, before and after</title>
<style>
body { font: 14px system-ui, sans-serif; margin: 24px; background: #fafafa; color: #111; }
section { margin-bottom: 48px; }
.pair { display: flex; gap: 16px; flex-wrap: wrap; align-items: flex-start; }
figure { margin: 0; }
img { max-width: 600px; height: auto; border: 1px solid #ddd; display: block; }
figcaption { color: #555; font-size: 12px; margin-top: 4px; }
h3 { font-size: 13px; color: #555; }
</style>
<h1>Ask and Listen, before (dev) and after (ticket 10)</h1>
<p>Built windows in headless Chromium at their Electron sizes, with a fake window.api, over a bright and a dark background. Images at 2x. The height is the last one the window asked main for (Ask caps at 650, Listen presets at the smallest Listen size, 400x250).</p>
${sections}
`,
);
