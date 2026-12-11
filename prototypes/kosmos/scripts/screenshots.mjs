// Opens every variant in headless Chromium, drives each window into view, screenshots
// preset × window into screenshots/, and fails on any console error or warning.
// Run with the dev server up: node scripts/screenshots.mjs [baseUrl]
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:5199/";
const out = join(dirname(fileURLToPath(import.meta.url)), "../screenshots");
mkdirSync(out, { recursive: true });
const names = ["warm", "soft", "console", "night", "iris"];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const problems = [];
page.on("console", (msg) => {
  if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
});
page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

const win = (name) => page.locator(`[data-slot="overlay-window"][data-window="${name}"]`);
const settle = () => page.waitForTimeout(450);

for (const [i, name] of names.entries()) {
  await page.goto(`${base}?v=${i + 1}&still`);
  await win("ask").waitFor();
  await settle();
  const shot = (label, locator, pad = 24) =>
    locator.boundingBox().then((box) =>
      page.screenshot({
        path: join(out, `${i + 1}-${name}-${label}.png`),
        clip: {
          x: Math.max(0, box.x - pad),
          y: Math.max(0, box.y - pad),
          width: box.width + pad * 2,
          height: box.height + pad * 2,
        },
      }),
    );

  await page.screenshot({ path: join(out, `${i + 1}-${name}-scene.png`) });
  await shot("header", win("header"));
  await shot("listen-transcript", win("listen"));
  await shot("ask", win("ask"));

  await win("listen").getByRole("radio", { name: "Insights" }).click();
  await settle();
  await shot("listen-insights", win("listen"));

  await page.locator('[data-slot="settings-trigger"]').hover();
  await win("settings").waitFor();
  await settle();
  await shot("settings", win("settings"));
  await page.screenshot({ path: join(out, `${i + 1}-${name}-scene-settings.png`) });
  await page.mouse.move(1300, 800);
  await page.waitForTimeout(500);

  // Every control responds: ask a question, stream, pause and finish the session.
  await win("ask").getByRole("textbox", { name: "Ask anything" }).fill("Suggest follow-up questions");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  await shot("ask-thinking", win("ask"));
  await page.waitForTimeout(2600);
  await win("header").getByRole("button", { name: "Stop listening" }).click();
  await win("header").getByRole("button", { name: "Done" }).click();
  await settle();
  await shot("listen-after", win("listen"));
}

await browser.close();
if (problems.length) {
  console.error(`Console not clean:\n${[...new Set(problems)].join("\n")}`);
  process.exit(1);
}
console.log(`Console clean. Screenshots in ${out}`);
