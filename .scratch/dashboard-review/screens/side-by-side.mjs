// Builds one page that shows two screenshot runs side by side, in light and dark.
//   node side-by-side.mjs <folder>
// <folder> holds before/ and after/, each written by `run.sh shoot <folder>/<before|after>`.
// Writes <folder>/index.html. A pair is "same" when both files are byte for byte equal.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const folder = process.argv[2];
if (!folder) {
  console.error("usage: node side-by-side.mjs <folder with before/ and after/>");
  process.exit(2);
}
const SCHEMES = ["light", "dark"];
const names = [
  ...new Set(
    ["before", "after"].flatMap((run) =>
      SCHEMES.flatMap((scheme) => {
        const dir = path.join(folder, run, scheme);
        return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".png")) : [];
      }),
    ),
  ),
].sort();

const read = (run, scheme, name) => {
  const file = path.join(folder, run, scheme, name);
  return existsSync(file) ? readFileSync(file) : null;
};

const rows = names.map((name) => {
  const cells = SCHEMES.map((scheme) => {
    const before = read("before", scheme, name);
    const after = read("after", scheme, name);
    const same = before !== null && after !== null && before.equals(after);
    return { scheme, same, before: before !== null, after: after !== null };
  });
  return { name: name.replace(/\.png$/, ""), file: name, cells };
});

const changed = (scheme) =>
  rows.filter((r) => !r.cells.find((c) => c.scheme === scheme).same).length;

const img = (run, scheme, file, present) =>
  present
    ? `<a href="${run}/${scheme}/${file}"><img loading="lazy" src="${run}/${scheme}/${file}" alt="${run} ${scheme} ${file}"></a>`
    : `<div class="missing">missing</div>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Dashboard screens: before and after</title>
<style>
  body { font: 14px/1.4 -apple-system, system-ui, sans-serif; margin: 24px; background: #f4f4f5; color: #18181b; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  nav { position: sticky; top: 0; background: #f4f4f5; padding: 8px 0; z-index: 1; }
  nav a { margin-right: 10px; }
  section { margin: 28px 0; }
  h2 { font-size: 16px; margin: 0 0 8px; font-family: ui-monospace, monospace; }
  .tag { font-size: 12px; padding: 1px 8px; border-radius: 99px; background: #e4e4e7; margin-left: 6px; font-family: system-ui; }
  .tag.changed { background: #dbeafe; color: #1e40af; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  figure { margin: 0; }
  figcaption { font-size: 12px; color: #52525b; margin-bottom: 4px; }
  img { width: 100%; border: 1px solid #d4d4d8; border-radius: 6px; display: block; }
  .missing { height: 120px; display: grid; place-items: center; border: 1px dashed #a1a1aa; border-radius: 6px; }
</style></head><body>
<h1>Dashboard screens: before (left) and after (right)</h1>
<p>${rows.length} screens. Changed in light: ${changed("light")}. Changed in dark: ${changed("dark")}. Click an image for full size.</p>
<nav>${rows.map((r) => `<a href="#${r.name}">${r.name}</a>`).join("")}</nav>
${rows
  .map(
    (r) => `<section id="${r.name}"><h2>${r.name}${r.cells
      .map((c) => `<span class="tag ${c.same ? "" : "changed"}">${c.scheme}: ${c.same ? "same" : "changed"}</span>`)
      .join("")}</h2>
${r.cells
  .map(
    (c) => `<div class="grid">
  <figure><figcaption>before, ${c.scheme}</figcaption>${img("before", c.scheme, r.file, c.before)}</figure>
  <figure><figcaption>after, ${c.scheme}</figcaption>${img("after", c.scheme, r.file, c.after)}</figure>
</div>`,
  )
  .join("\n")}</section>`,
  )
  .join("\n")}
</body></html>
`;

writeFileSync(path.join(folder, "index.html"), html);
console.log(
  `${path.join(folder, "index.html")}: ${rows.length} screens, changed light ${changed("light")}, dark ${changed("dark")}`,
);
