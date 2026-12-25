// Reads the two runs of measure.mjs (<out dir>/before and <out dir>/after) and writes
// <out dir>/index.html: each window over the bright and the dark background, before and after side
// by side, with the measured glass, and every element inside the shell whose computed look changed.
//
//   node .scratch/kosmos-ui/glass-proof/compare.mjs <out dir>
import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve(process.argv[2] ?? "");
const read = (label) => JSON.parse(fs.readFileSync(path.join(outDir, label, "measured.json"), "utf8"));
const before = read("before");
const after = read("after");

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function innerChanges(beforeInner, afterInner) {
  const changes = [];
  for (const key of new Set([...Object.keys(beforeInner), ...Object.keys(afterInner)])) {
    const was = beforeInner[key];
    const now = afterInner[key];
    if (!was || !now) {
      changes.push({ key, prop: was ? "removed" : "added", was: was ? "present" : "", now: now ? "present" : "" });
      continue;
    }
    for (const prop of Object.keys(was)) if (was[prop] !== now[prop]) changes.push({ key, prop, was: was[prop], now: now[prop] });
  }
  return changes;
}

const glassRows = (glass) =>
  ["element", "backgroundColor", "backdropFilter", "border", "boxShadow", "borderRadius"]
    .map((field) => `<tr><th>${field}</th><td>${escape(glass?.[field] ?? "none")}</td></tr>`)
    .join("");

/* The fill each --glass-transparency value gives, on one window of each level (after only). */
function sweepSection(sweep) {
  if (!sweep) return "";
  const rows = Object.entries(sweep)
    .flatMap(([name, byValue]) =>
      Object.entries(byValue).map(
        ([value, read]) => `<tr><td>${name}</td><td>${value}</td><td>${escape(read?.background ?? "none")}</td><td>${escape(read?.backdrop ?? "")}</td><td>${escape(read?.edge ?? "")}</td></tr>`,
      ),
    )
    .join("");
  return `<section><h2>Transparency setting</h2><p>Only <code>--glass-transparency</code> set on &lt;html&gt; (what ticket 13's slider does), read back on the header (shell) and Settings (solid).</p>
    <table class="changes"><tr><th>window</th><th>--glass-transparency</th><th>background</th><th>backdrop-filter</th><th>edge</th></tr>${rows}</table></section>`;
}

const summary = [];
let sections = "";
const windows = Object.keys(after).filter((name) => name !== "transparencySweep");
for (const name of windows) {
  const changes = innerChanges(before[name].dark.inner, after[name].dark.inner);
  summary.push({ name, before: before[name].dark.glass, after: after[name].dark.glass, innerChanges: changes.length });
  const images = ["bright", "dark"]
    .map(
      (bg) => `<div class="pair"><figure><img src="before/${name}-${bg}.png"><figcaption>before, ${bg}</figcaption></figure>
      <figure><img src="after/${name}-${bg}.png"><figcaption>after, ${bg}</figcaption></figure></div>`,
    )
    .join("");
  const changeRows = changes
    .map((c) => `<tr><td>${escape(c.key)}</td><td>${escape(c.prop)}</td><td>${escape(c.was)}</td><td>${escape(c.now)}</td></tr>`)
    .join("");
  sections += `<section><h2>${name}</h2>${images}
    <div class="tables"><table><caption>before</caption>${glassRows(before[name].dark.glass)}</table>
    <table><caption>after</caption>${glassRows(after[name].dark.glass)}</table></div>
    <details${changes.length ? " open" : ""}><summary>Elements inside the shell whose computed look changed: ${changes.length}</summary>
    <table class="changes"><tr><th>element</th><th>property</th><th>before</th><th>after</th></tr>${changeRows}</table></details></section>`;
}

fs.writeFileSync(
  path.join(outDir, "index.html"),
  `<!doctype html><meta charset="utf-8"><title>Desktop glass, before and after</title>
<style>
body { font: 14px system-ui, sans-serif; margin: 24px; background: #fafafa; color: #111; }
section { margin-bottom: 48px; }
.pair { display: flex; gap: 16px; margin-bottom: 12px; flex-wrap: wrap; }
figure { margin: 0; }
img { max-width: 600px; height: auto; border: 1px solid #ddd; display: block; }
figcaption { color: #555; font-size: 12px; margin-top: 4px; }
.tables { display: flex; gap: 24px; flex-wrap: wrap; }
table { border-collapse: collapse; font: 12px ui-monospace, monospace; }
th, td { text-align: left; padding: 2px 8px; border-bottom: 1px solid #eee; vertical-align: top; }
caption { text-align: left; font-weight: 600; }
.changes td { max-width: 420px; word-break: break-all; }
</style>
<h1>Desktop glass, before (dev) and after (ticket 08)</h1>
<p>Built windows in headless Chromium at their Electron sizes, with a fake window.api, over a bright and a dark background. Images at 2x. Tables: the computed glass of the outer shell, over the dark background. "Elements inside the shell" compares every element's color, background, border, radius, shadow, font, line height, letter spacing, opacity and transition duration; an opacity a few thousandths apart is a looping animation caught at a different moment.</p>
${sections}${sweepSection(after.transparencySweep)}`,
);
fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify({ windows: summary, transparencySweep: after.transparencySweep }, null, 2));
for (const row of summary) console.log(`${row.name}: inner elements changed ${row.innerChanges}`);
