// Writes index.html (every shot from measure.mjs, one table per window: rows are the background
// and blur, columns Transparency 0, 55 and 100) and a PNG of each table, sheet-<window>.png.
//
//   node .scratch/kosmos-ui/transparency-proof/sheet.mjs <out dir>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const [outDir] = process.argv.slice(2);
if (!outDir) {
  console.error("usage: sheet.mjs <out dir>");
  process.exit(2);
}

const WINDOWS = { header: 600, ask: 750, settings: 240 };
const VALUES = [0, 55, 100];
const ROWS = ["bright-blur", "bright-no-blur", "dark-blur", "dark-no-blur"];

const table = (name, width) => `
  <section id="${name}">
    <h2>${name}</h2>
    <table>
      <tr><th></th>${VALUES.map((value) => `<th>Transparency ${value}</th>`).join("")}</tr>
      ${ROWS.map((row) => `<tr><th>${row}</th>${VALUES.map((value) => `<td><img src="shots/${name}-${value}-${row}.png" width="${width}"></td>`).join("")}</tr>`).join("")}
    </table>
  </section>`;

const drag = `
  <section id="drag">
    <h2>settings: End on the slider, 55 to 100 (the glass follows the broadcast)</h2>
    <table><tr>${["bright", "dark"].map((background) => `<td><img src="shots/settings-drag-55-to-100-${background}-no-blur.png" width="240"></td>`).join("")}</tr></table>
  </section>`;

const html = `<!doctype html><meta charset="utf-8"><title>Transparency proof (ticket 13)</title>
<style>body{font:13px system-ui;margin:16px;background:#fff;color:#111}table{border-collapse:collapse}td,th{padding:6px;vertical-align:top;text-align:left}section{margin-bottom:24px}</style>
<p>blur: the page draws the background, so the glass blurs it. no-blur: backdrop-filter off, closer to the real app, where Electron does not blur the desktop behind a transparent window.</p>
${Object.entries(WINDOWS)
  .map(([name, width]) => table(name, width))
  .join("")}${drag}`;

fs.writeFileSync(path.join(outDir, "index.html"), html);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2600, height: 800 } });
await page.goto(pathToFileURL(path.resolve(outDir, "index.html")).href);
await page.waitForLoadState("load");
for (const name of [...Object.keys(WINDOWS), "drag"]) {
  await page.locator(`#${name}`).screenshot({ path: path.join(outDir, `sheet-${name}.png`) });
}
await browser.close();
