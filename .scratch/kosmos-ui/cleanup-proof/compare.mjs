// Ticket 12: compares every screenshot of shoot-all.sh pixel by pixel, <a> against <b>, and writes
// shots/<a>-vs-<b>.json (changed pixels per shot, and the box they sit in) and, for "before"
// against "after", shots/index.html with the two images and a diff image of each changed shot.
//
//   node .scratch/kosmos-ui/cleanup-proof/compare.mjs before after
//
// A pixel counts as changed when any channel differs at all. The compare runs in headless
// Chromium (canvas getImageData), so it needs no image library.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const [a = "before", b = "after"] = process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname);
const shots = path.join(here, "shots");

const pairs = [];
for (const harness of fs.readdirSync(shots).filter((name) => fs.statSync(path.join(shots, name)).isDirectory())) {
  const dirA = path.join(shots, harness, a);
  const dirB = path.join(shots, harness, b);
  if (!fs.existsSync(dirA) || !fs.existsSync(dirB)) continue;
  for (const file of fs.readdirSync(dirA).filter((name) => /\.(png|jpg)$/.test(name)).sort()) {
    pairs.push({ harness, file, fileA: path.join(dirA, file), fileB: path.join(dirB, file) });
  }
}

function diffInPage([srcA, srcB]) {
  const load = (src) =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  return Promise.all([load(srcA), load(srcB)]).then(([imageA, imageB]) => {
    if (imageA.width !== imageB.width || imageA.height !== imageB.height)
      return { sizeA: [imageA.width, imageA.height], sizeB: [imageB.width, imageB.height], changed: -1 };
    const { width, height } = imageA;
    const pixels = (image) => {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, width, height).data;
    };
    const pa = pixels(imageA);
    const pb = pixels(imageB);
    const out = new OffscreenCanvas(width, height);
    const context = out.getContext("2d");
    context.globalAlpha = 0.25;
    context.drawImage(imageB, 0, 0);
    const overlay = context.getImageData(0, 0, width, height);
    let changed = 0;
    let maxDelta = 0;
    let box = null;
    for (let i = 0; i < pa.length; i += 4) {
      const delta = Math.max(...[0, 1, 2, 3].map((c) => Math.abs(pa[i + c] - pb[i + c])));
      if (delta === 0) continue;
      changed += 1;
      maxDelta = Math.max(maxDelta, delta);
      const x = (i / 4) % width;
      const y = Math.floor(i / 4 / width);
      box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
      overlay.data.set([255, 0, 0, 255], i);
    }
    context.putImageData(overlay, 0, 0);
    return out.convertToBlob().then(async (blob) => {
      const buffer = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of buffer) binary += String.fromCharCode(byte);
      return { size: [width, height], changed, maxDelta, box, diff: changed > 0 ? btoa(binary) : null };
    });
  });
}

const dataUrl = (file) => `data:image/${file.endsWith(".jpg") ? "jpeg" : "png"};base64,${fs.readFileSync(file).toString("base64")}`;
const browser = await chromium.launch();
const page = await browser.newPage();
const results = [];
for (const pair of pairs) {
  const result = await page.evaluate(diffInPage, [dataUrl(pair.fileA), dataUrl(pair.fileB)]);
  let diffFile = null;
  if (result.diff && a === "before" && b === "after") {
    diffFile = path.join(pair.harness, "diff", pair.file);
    fs.mkdirSync(path.join(shots, pair.harness, "diff"), { recursive: true });
    fs.writeFileSync(path.join(shots, diffFile), Buffer.from(result.diff, "base64"));
  }
  delete result.diff;
  results.push({ harness: pair.harness, file: pair.file, ...result, diffFile });
}
await browser.close();

fs.writeFileSync(path.join(shots, `${a}-vs-${b}.json`), JSON.stringify(results, null, 2));
const changed = results.filter((result) => result.changed !== 0);
console.log(`${a} vs ${b}: ${results.length} shots, ${changed.length} changed`);
for (const result of changed)
  console.log(`  ${result.harness}/${result.file}: ${result.changed === -1 ? `size ${result.sizeA} -> ${result.sizeB}` : `${result.changed} px, max delta ${result.maxDelta}, box ${result.box}`}`);

if (a === "before" && b === "after") {
  const row = (result) => {
    const note = result.changed === 0 ? "no pixel changed" : result.changed === -1 ? "size changed" : `${result.changed} pixels changed (max channel delta ${result.maxDelta}), box ${result.box.join(", ")}`;
    const diff = result.diffFile ? `<figure><img src="${result.diffFile}"><figcaption>changed pixels in red</figcaption></figure>` : "";
    return `<section class="${result.changed === 0 ? "same" : "changed"}"><h3>${result.harness} / ${result.file}: ${note}</h3><div class="pair"><figure><img src="${result.harness}/before/${result.file}"><figcaption>before (dev)</figcaption></figure><figure><img src="${result.harness}/after/${result.file}"><figcaption>after (ticket 12)</figcaption></figure>${diff}</div></section>`;
  };
  fs.writeFileSync(
    path.join(shots, "index.html"),
    `<!doctype html><meta charset="utf-8"><title>Ticket 12: every window, before and after</title>
<style>
body { font: 14px system-ui, sans-serif; margin: 24px; background: #fafafa; color: #111; }
section { margin-bottom: 32px; }
section.same h3 { color: #2a7a2a; }
section.changed h3 { color: #b42318; }
.pair { display: flex; gap: 16px; flex-wrap: wrap; align-items: flex-start; }
figure { margin: 0; }
img { max-width: 520px; height: auto; border: 1px solid #ddd; display: block; }
figcaption { color: #555; font-size: 12px; margin-top: 4px; }
</style>
<h1>Ticket 12: every window, before (dev) and after (the cleanup)</h1>
<p>${results.length} shots from shoot-all.sh, compared pixel by pixel; ${changed.length} changed. Changed shots come first.</p>
${[...changed, ...results.filter((result) => result.changed === 0)].map(row).join("\n")}
`,
  );
}
