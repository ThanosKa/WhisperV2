// Opens every preset x screen x mode in headless Chromium, saves a screenshot of each,
// and fails if the console logs an error or warning.
// Usage (from WhisperV2, dev server running): node whisper_web/app/prototypes/kosmos/scripts/shoot.mjs [baseUrl] [filter]
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const base = process.argv[2] ?? "http://localhost:3077";
const filter = process.argv[3] ?? "";
const outDir = join(here, "../screenshots");
mkdirSync(outDir, { recursive: true });

const presets = ["warm", "soft", "console", "night", "iris"];
const screens = [
  ["activity", "screen=activity"],
  ["session", "screen=session&id=s-0412"],
  ["transcript", "screen=session&id=s-0412", "transcript"],
  ["personalize", "screen=personalize"],
  ["settings", "screen=settings&tab=profile"],
  ["privacy", "screen=settings&tab=privacy"],
];
const modes = ["light", "dark"];

const browser = await chromium.launch();
const problems = [];
for (const mode of modes) {
  for (const [p, preset] of presets.entries()) {
    for (const [name, query, open] of screens) {
      const file = `${preset}-${mode}-${name}.png`;
      if (filter && !file.includes(filter)) continue;
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      page.on("console", (msg) => {
        if (msg.type() === "error" || msg.type() === "warning")
          problems.push(`${file}: [${msg.type()}] ${msg.text()}`);
      });
      page.on("pageerror", (err) =>
        problems.push(`${file}: [pageerror] ${err.message}`),
      );
      await page.goto(
        `${base}/prototypes/kosmos/?v=${p + 1}&mode=${mode}&${query}`,
        {
          waitUntil: "load",
        },
      );
      await page.waitForSelector(".proto-picker[data-ready]");
      // Hide the Next.js dev badge, which sits over the sidebar's user menu.
      await page.addStyleTag({
        content: "nextjs-portal { display: none !important; }",
      });
      if (open === "transcript") {
        await page
          .getByRole("button", { name: /transcript/i })
          .first()
          .click();
        await page.waitForTimeout(600);
      }
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(outDir, file) });
      await page.close();
    }
  }
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "console clean");
process.exitCode = problems.length ? 1 : 0;
