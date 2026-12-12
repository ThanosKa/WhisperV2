// Drives every control on catalog.html in headless Chromium, screenshots each section (light, then
// the dashboard column in dark) into screenshots/catalog/, measures how text reads on the glass at
// 0, 55 and 100% tint, checks the Transparency slider in the scene's Settings window, and fails on
// any console error or warning or any step that did not do what it should.
// Run with the dev server up: node scripts/catalog-screens.mjs [baseUrl]
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

const base = process.argv[2] ?? "http://127.0.0.1:5199/";
const out = join(dirname(fileURLToPath(import.meta.url)), "../screenshots/catalog");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(base).origin });
const page = await context.newPage();
page.setDefaultTimeout(5000);
const problems = [];
page.on("console", (msg) => {
  if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
});
page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

const failures = [];
let steps = 0;
async function step(label, fn) {
  steps += 1;
  try {
    await fn();
  } catch (error) {
    const lines = String(error.message).split("\n");
    const why = lines.filter((l) => /waiting for locator|intercepts|not stable|not visible|not enabled|outside of the viewport/.test(l)).slice(0, 3);
    failures.push([`${label}: ${lines[0]}`, ...why.map((l) => `    ${l.trim()}`)].join("\n"));
  }
}

const T = { timeout: 4000 };
const section = (id) => page.locator(`[data-catalog-section="${id}"]`);
const cell = (id, column) => section(id).locator(`[data-catalog-cell="${column}"]`);
const portal = (column) => page.locator(`[data-catalog-portal="${column}"]`);
const toast = (column, text) => portal(column).locator("[data-sonner-toast]", { hasText: text }).first();
const settle = (ms = 350) => page.waitForTimeout(ms);
const expectToast = (column, text) => toast(column, text).waitFor(T);
const clearToasts = async () => {
  await page.evaluate(() => window.dismissCatalogToasts());
  await page.locator("[data-sonner-toast]").first().waitFor({ state: "detached", timeout: 3000 }).catch(() => {});
};

const ids = await page
  .goto(`${base}catalog.html`)
  .then(() => page.evaluate(() => localStorage.removeItem("whisper-proto-glass-opacity")))
  .then(() => page.reload())
  .then(() => page.locator("[data-catalog-section]").first().waitFor())
  .then(() => page.locator("[data-catalog-section]").evaluateAll((els) => els.map((el) => el.id)));
const number = (id) => String(ids.indexOf(id) + 1).padStart(2, "0");

async function shoot(id, suffix = "") {
  await settle(300); // let popups finish their entrance
  const box = await section(id).boundingBox({ timeout: 3000 }).catch(() => null);
  if (!box) {
    failures.push(`screenshot ${id}${suffix}: section not on the page`);
    return;
  }
  const clip = { x: box.x - 12, y: box.y - 12, width: box.width + 24, height: Math.min(box.height + 24, 4000) };
  // A section that fits is shot as it is on screen: a full-page shot resizes the viewport, which
  // closes any open popup. A taller one needs fullPage, whose clip counts from the top of the page.
  const fits = clip.y >= 0 && clip.y + clip.height <= page.viewportSize().height;
  if (!fits) clip.y += await page.evaluate(() => window.scrollY);
  await page.screenshot({ path: join(out, `${number(id)}-${id}${suffix}.png`), clip, fullPage: !fits });
}
async function visit(id) {
  await section(id).scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => failures.push(`visit ${id}: section not on the page`));
  await page.evaluate((target) => document.getElementById(target)?.scrollIntoView({ block: "start" }), id);
  await settle(200);
}

// ---------- the sticky index links work ----------
await step("index link jumps to Dialog", async () => {
  await page.getByRole("link", { name: /Dialog$/ }).click();
  await settle(400);
  const top = await section("dialog").evaluate((el) => el.getBoundingClientRect().top);
  if (top < 0 || top > 200) throw new Error(`Dialog section at ${top}px after the jump`);
  await page.evaluate(() => window.scrollTo(0, 0));
});

// ---------- 1 Button ----------
await visit("button");
await step("desktop Listen → Pause → Resume → Done", async () => {
  const c = cell("button", "desktop");
  await c.getByRole("button", { name: "Listen" }).click();
  await c.getByRole("button", { name: "Pause" }).click();
  await c.getByRole("button", { name: "Resume" }).click();
  await c.getByRole("button", { name: "Pause" }).waitFor(T);
});
await step("desktop Use Screen toggles pressed", async () => {
  const b = cell("button", "desktop").getByRole("button", { name: "Use Screen" });
  await b.click();
  if ((await b.getAttribute("aria-pressed")) !== "true") throw new Error("not pressed");
});
await step("desktop Upgrade to Pro toast", async () => {
  await cell("button", "desktop").getByRole("button", { name: "Upgrade to Pro" }).click();
  await expectToast("desktop", "Opening Upgrade to Pro");
});
await step("site Upgrade to Pro shows Processing…", async () => {
  await cell("button", "site").getByRole("button", { name: "Upgrade to Pro" }).first().click();
  await cell("button", "site").getByRole("button", { name: "Processing…" }).waitFor(T);
});
await step("dashboard Save shows Saving…", async () => {
  await cell("button", "dashboard").getByRole("button", { name: "Save", exact: true }).last().click();
  await cell("button", "dashboard").getByRole("button", { name: "Saving…" }).waitFor(T);
});
await cell("button", "dashboard").getByRole("button", { name: "Cancel" }).hover();
await shoot("button");
await step("dashboard Save toast after the spinner", () => expectToast("dashboard", "Display name saved"));
await step("site toast after the spinner", () => expectToast("site", "Opening checkout"));
await clearToasts();

// ---------- 2 Icon button + tooltip ----------
await visit("icon-button");
await step("desktop tooltip on hover", async () => {
  await cell("icon-button", "desktop").getByRole("button", { name: "Copy answer" }).first().hover();
  await portal("desktop").getByText("Copy answer").waitFor(T);
});
await shoot("icon-button");
await step("desktop Copy answer toast", async () => {
  await cell("icon-button", "desktop").getByRole("button", { name: "Copy answer" }).first().click();
  await expectToast("desktop", "Answer copied");
});
await step("dashboard disabled button keeps its tooltip", async () => {
  await cell("icon-button", "dashboard").getByRole("button", { name: "View transcript" }).hover();
  await portal("dashboard").getByText("Nothing was said yet.").waitFor(T);
});
await step("dashboard copy flips to Copied", async () => {
  await cell("icon-button", "dashboard").getByRole("button", { name: "Copy answer" }).click();
  await cell("icon-button", "dashboard").getByRole("button", { name: "Copied" }).waitFor(T);
});
await page.mouse.move(5, 500);
await clearToasts();

// ---------- 3, 4 static ----------
for (const id of ["kbd", "badge"]) {
  await visit(id);
  await shoot(id);
}

// ---------- 5 Input ----------
await visit("input");
await step("desktop Ask field sends on Enter", async () => {
  const field = cell("input", "desktop").getByRole("textbox", { name: "Ask anything" });
  await field.fill("Suggest follow-up questions");
  await field.press("Enter");
  await expectToast("desktop", "Question sent");
});
await step("desktop model picker in the field", async () => {
  await cell("input", "desktop").getByRole("combobox", { name: "AI model" }).click();
  await portal("desktop").getByRole("option", { name: "Claude Haiku" }).click();
  await cell("input", "desktop").getByText("Claude Haiku").waitFor(T);
});
await step("dashboard search typing", async () => {
  await cell("input", "dashboard").getByRole("searchbox", { name: "Search meetings" }).fill("Northwind");
  await cell("input", "dashboard").getByRole("textbox", { name: "Display name" }).focus();
});
await shoot("input");
await clearToasts();

// ---------- 6 Textarea ----------
await visit("textarea");
await step("textarea over the limit turns invalid", async () => {
  const area = cell("textarea", "dashboard").getByRole("textbox");
  await area.fill("Keep answers under three sentences. ".repeat(60));
  await cell("textarea", "dashboard").getByText(/^2\d{3}\/2000$/).waitFor(T);
  await shoot("textarea", "-over-limit");
  await area.fill("Keep answers under three sentences. Lead with the number.");
});
await shoot("textarea");

// ---------- 8 Select ----------
await visit("select");
await step("desktop Listen model select", async () => {
  await cell("select", "desktop").getByRole("combobox").first().click();
  await portal("desktop").getByRole("option").nth(1).waitFor(T);
  await shoot("select", "-open");
  await portal("desktop").getByRole("option").nth(1).click();
});
await step("dashboard speaker select", async () => {
  await cell("select", "dashboard").getByRole("combobox", { name: "Speaker", exact: true }).click();
  await portal("dashboard").getByRole("option", { name: "Maya Chen" }).click();
  await cell("select", "dashboard").getByText("Maya Chen").waitFor(T);
});
await shoot("select");

// ---------- 10 Dropdown menu ----------
await visit("dropdown-menu");
await step("dashboard row menu Rename", async () => {
  await cell("dropdown-menu", "dashboard").getByRole("button", { name: "Actions for Northwind pricing call" }).click();
  await portal("dashboard").getByRole("menuitem", { name: "Rename" }).waitFor(T);
  await shoot("dropdown-menu", "-open");
  await portal("dashboard").getByRole("menuitem", { name: "Rename" }).click();
  await expectToast("dashboard", "Renamed");
});
await step("site language to Ελληνικά", async () => {
  await cell("dropdown-menu", "site").getByRole("button", { name: /English/ }).click();
  await portal("site").getByRole("menuitemradio", { name: "Ελληνικά" }).click();
  await cell("dropdown-menu", "site").getByRole("button", { name: /Ελληνικά/ }).waitFor(T);
});
await shoot("dropdown-menu");
await clearToasts();

// ---------- 11 Popover ----------
await visit("popover");
await step("desktop credits popover", async () => {
  await cell("popover", "desktop").getByRole("button", { name: "40% used" }).click();
  await portal("desktop").getByText("40% used this month").waitFor(T);
  await shoot("popover", "-open");
  await portal("desktop").getByRole("button", { name: "Buy Credits" }).click();
  await expectToast("desktop", "Opening Buy Credits");
  await page.keyboard.press("Escape");
});
await step("dashboard filter popover", async () => {
  await cell("popover", "dashboard").getByRole("button", { name: /Kind/ }).click();
  await portal("dashboard").getByRole("checkbox", { name: "Meetings" }).click();
  await page.keyboard.press("Escape");
  await cell("popover", "dashboard").getByRole("button", { name: /Kind\s*1/ }).waitFor(T);
});
await shoot("popover");
await clearToasts();

// ---------- 12 Switch ----------
await visit("switch");
await step("Stealth Mode off", async () => {
  await cell("switch", "desktop").getByRole("switch").click();
  await cell("switch", "desktop").getByText("Visible in screen shares.").waitFor(T);
});
await step("Error reports off", async () => {
  const s = cell("switch", "dashboard").getByRole("switch").first();
  await s.click();
  if ((await s.getAttribute("aria-checked")) !== "false") throw new Error("still on");
});
await shoot("switch");

// ---------- 13 Checkbox ----------
await visit("checkbox");
await step("select all, then one off", async () => {
  const c = cell("checkbox", "dashboard");
  await c.getByRole("checkbox", { name: "Select all" }).click();
  await c.getByRole("checkbox", { name: "Weekly product review" }).click();
  if ((await c.getByRole("checkbox", { name: "Select all" }).getAttribute("aria-checked")) !== "mixed")
    throw new Error("Select all is not mixed");
});
await shoot("checkbox");

// ---------- 14 Radio ----------
await visit("radio");
await step("desktop radio Opus", async () => {
  await cell("radio", "desktop").getByRole("radio", { name: /Opus/ }).click();
});
await step("dashboard radio card Recruiting", async () => {
  await cell("radio", "dashboard").getByRole("radio", { name: /Recruiting/ }).click();
  if ((await cell("radio", "dashboard").getByRole("radio", { name: /Recruiting/ }).getAttribute("aria-checked")) !== "true")
    throw new Error("not checked");
});
await shoot("radio");

// ---------- 15 Segmented ----------
await visit("segmented-control");
await step("Insights and Questions", async () => {
  await cell("segmented-control", "desktop").getByRole("radio", { name: "Insights" }).click();
  await cell("segmented-control", "desktop").getByText(/Sales Insights, updated/).waitFor(T);
  await cell("segmented-control", "dashboard").getByRole("radio", { name: /Questions/ }).click();
});
await shoot("segmented-control");

// ---------- 16 Tabs ----------
await visit("tabs");
await step("tabs switch", async () => {
  await cell("tabs", "dashboard").getByRole("tab", { name: "Data & Privacy" }).click();
  await cell("tabs", "dashboard").getByText(/Diagnostics, the Privacy Policy/).waitFor(T);
  await cell("tabs", "site").getByRole("tab", { name: "Billing" }).click();
  await cell("tabs", "site").getByText(/Update your payment method/).waitFor(T);
});
await shoot("tabs");

// ---------- 17 Transparency ----------
await visit("transparency");
const slider = cell("transparency", "desktop").getByRole("slider");
const readGlass = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--glass-opacity").trim());
const liveSample = cell("transparency", "desktop").locator('[aria-label="Live glass"]');

/** WCAG contrast of the sample's main line against the glass behind it: the mean and the worst 5% of pixels. */
async function contrastOf(windowLocator) {
  const color = await windowLocator.locator("span.text-small").first().evaluate((el) => {
    const c = document.createElement("canvas").getContext("2d");
    c.fillStyle = getComputedStyle(el).color;
    c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  });
  await windowLocator.evaluate((el) => el.setAttribute("data-measure", ""));
  await page.addStyleTag({ content: "[data-measure] * { visibility: hidden !important; }" }).then((tag) => tag.evaluate((n) => n.setAttribute("id", "measure-style")));
  const buffer = await windowLocator.screenshot();
  await page.evaluate(() => {
    document.getElementById("measure-style")?.remove();
    document.querySelector("[data-measure]")?.removeAttribute("data-measure");
  });
  const { data, info } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const inset = Math.round(info.width * 0.06);
  const values = [];
  for (let y = inset; y < info.height - inset; y += 2)
    for (let x = inset; x < info.width - inset; x += 2) {
      const i = (y * info.width + x) * 3;
      values.push(lum(data[i], data[i + 1], data[i + 2]));
    }
  values.sort((a, b) => a - b);
  const fg = lum(...color);
  const ratio = (bg) => (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return { mean: ratio(mean).toFixed(1), worst: ratio(values[Math.floor(values.length * 0.95)]).toFixed(1) };
}

const readability = {};
await step("slider Home → 0%, every glass follows", async () => {
  await slider.focus();
  await page.keyboard.press("Home");
  if ((await readGlass()) !== "0%") throw new Error(`--glass-opacity is ${await readGlass()}`);
  await settle();
  await shoot("transparency", "-0");
  readability[0] = await contrastOf(liveSample);
});
await step("slider End → 100%", async () => {
  await slider.focus();
  await page.keyboard.press("End");
  if ((await readGlass()) !== "100%") throw new Error(`--glass-opacity is ${await readGlass()}`);
  await settle();
  await shoot("transparency", "-100");
  readability[100] = await contrastOf(liveSample);
});
await step("slider back to 55% by steps of 5", async () => {
  await slider.focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < 11; i += 1) await page.keyboard.press("ArrowRight");
  if ((await readGlass()) !== "55%") throw new Error(`--glass-opacity is ${await readGlass()}`);
  const text = await slider.getAttribute("aria-valuetext");
  if (!text?.includes("today's look")) throw new Error(`aria-valuetext is ${text}`);
  await settle();
  readability[55] = await contrastOf(liveSample);
});
await shoot("transparency");

// ---------- 18–22 ----------
for (const id of ["avatar", "card"]) {
  await visit(id);
  await shoot(id);
}
await step("desktop permission card Request", async () => {
  await cell("card", "desktop").getByRole("button", { name: "Request…" }).click();
  await expectToast("desktop", "Opening System Settings");
});
await clearToasts();

await visit("settings-card");
await step("settings card dirty → save → saved", async () => {
  const c = cell("settings-card", "dashboard");
  await c.getByRole("textbox").fill("Maya L.");
  await c.getByRole("button", { name: "Save" }).waitFor(T);
  await shoot("settings-card", "-dirty");
  await c.getByRole("button", { name: "Save" }).click();
  await expectToast("dashboard", "Display name saved");
});
await step("settings card empty name → error", async () => {
  const c = cell("settings-card", "dashboard");
  await c.getByRole("textbox").fill("");
  await c.getByRole("button", { name: "Save" }).click();
  await c.getByText("Enter a display name, then save again.").waitFor(T);
});
await shoot("settings-card");
await step("settings card Discard", async () => {
  await cell("settings-card", "dashboard").getByRole("button", { name: /Discard/ }).click();
});
await clearToasts();

for (const id of ["panel", "stat-card"]) {
  await visit(id);
  await shoot(id);
}

// ---------- 23 Credits meter ----------
await visit("credits-meter");
await step("meter 85% then 100%", async () => {
  await cell("credits-meter", "desktop").getByRole("radio", { name: "85%" }).click();
  await cell("credits-meter", "dashboard").getByRole("radio", { name: "100%" }).click();
  await cell("credits-meter", "dashboard").getByText("100% used this month").waitFor(T);
});
await step("site Buy Credits", async () => {
  await cell("credits-meter", "site").getByRole("button", { name: "Buy Credits" }).click();
  await cell("credits-meter", "site").getByRole("button", { name: "Processing…" }).waitFor(T);
});
await shoot("credits-meter");
await clearToasts();

for (const id of ["status-dot", "separator"]) {
  await visit(id);
  await shoot(id);
}

// ---------- 26 Scroll area ----------
await visit("scroll-area");
await step("scroll the transcript", async () => {
  const viewport = cell("scroll-area", "dashboard").locator("[data-slot='scroll-area-viewport']").first();
  await viewport.evaluate((el) => el.scrollBy(0, 120));
  const top = await viewport.evaluate((el) => el.scrollTop);
  if (top <= 0) throw new Error("did not scroll");
  await cell("scroll-area", "desktop").locator("[data-slot='scroll-area-viewport']").first().evaluate((el) => el.scrollBy(0, 80));
});
await shoot("scroll-area");

// ---------- 27 Accordion ----------
await visit("accordion");
await step("accordion opens the second answer", async () => {
  await cell("accordion", "dashboard").getByRole("button", { name: "Is analytics included in the team tier?" }).click();
  await cell("accordion", "dashboard").getByText(/Analytics is included from the team tier/).waitFor(T);
  await cell("accordion", "dashboard").getByRole("button", { name: "Copy answer" }).first().click();
  await expectToast("dashboard", "Answer copied");
});
await shoot("accordion");
await clearToasts();

// ---------- 28 Dialog ----------
await visit("dialog");
await step("rename dialog saves", async () => {
  await cell("dialog", "dashboard").getByRole("button", { name: "Rename" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename activity" });
  await dialog.getByRole("textbox").fill("Northwind pricing call: pilot");
  await shoot("dialog", "-rename");
  await dialog.getByRole("button", { name: "Save" }).click();
  await dialog.waitFor({ state: "hidden", ...T });
  await expectToast("dashboard", "Renamed");
  await cell("dialog", "dashboard").getByText("Title: Northwind pricing call: pilot").waitFor(T);
});
await step("delete dialog cancels, then deletes", async () => {
  await cell("dialog", "dashboard").getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this activity?" }).or(page.getByRole("dialog", { name: "Delete this activity?" }));
  await dialog.waitFor(T);
  await settle();
  await shoot("dialog", "-delete");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.waitFor({ state: "hidden", ...T });
  await cell("dialog", "dashboard").getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expectToast("dashboard", "Session deleted");
});
await step("dialog closes on Escape", async () => {
  await cell("dialog", "dashboard").getByRole("button", { name: "Rename" }).click();
  await page.getByRole("dialog", { name: "Rename activity" }).waitFor(T);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Rename activity" }).waitFor({ state: "hidden", ...T });
});
await shoot("dialog");
await clearToasts();

// ---------- 29 Alert ----------
await visit("alert");
await step("alert actions", async () => {
  await cell("alert", "desktop").getByRole("button", { name: "Buy Credits" }).click();
  await expectToast("desktop", "Opening Buy Credits");
  await cell("alert", "site").getByRole("button", { name: "Manage billing" }).click();
  await expectToast("site", "Opening billing");
});
await clearToasts();
await shoot("alert");

// ---------- 30 Drawer ----------
await visit("drawer");
await step("drawer opens and closes", async () => {
  await cell("drawer", "dashboard").getByRole("button", { name: "View transcript" }).click();
  const drawer = page.getByRole("dialog", { name: "Transcript" });
  await drawer.waitFor(T);
  await settle(600);
  await page.screenshot({ path: join(out, `${number("drawer")}-drawer-open.png`) });
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden", ...T });
});
await shoot("drawer");

// ---------- 31 Toast ----------
await visit("toast");
await step("toasts in each column", async () => {
  for (const name of ["Answer copied", "Transcript copied", "Error"])
    await cell("toast", "desktop").getByRole("button", { name }).click();
  for (const name of ["Renamed", "Saved", "Signed out", "Error"])
    await cell("toast", "dashboard").getByRole("button", { name }).click();
  await expectToast("desktop", "Whisper could not reach the server.");
  await expectToast("dashboard", "Could not delete");
  await settle(500);
  await page.screenshot({ path: join(out, `${number("toast")}-toast-viewport.png`) });
});
await shoot("toast");
await clearToasts();

// ---------- 32 Empty ----------
await visit("empty");
await step("empty state Clear search", async () => {
  await cell("empty", "dashboard").getByRole("button", { name: "Clear search" }).click();
  await cell("empty", "dashboard").getByRole("button", { name: /Search “pricing review” again/ }).click();
  await cell("empty", "dashboard").getByRole("button", { name: "Clear search" }).waitFor(T);
});
await shoot("empty");

for (const id of ["skeleton"]) {
  await visit(id);
  await shoot(id);
}

// ---------- 36 Sidebar ----------
await visit("sidebar");
await step("sidebar navigation", async () => {
  const c = cell("sidebar", "dashboard");
  await c.getByRole("link", { name: "Personalize" }).click();
  await c.locator("header").getByText("Personalize").waitFor(T);
  await c.getByRole("button", { name: "Settings" }).click();
  await c.getByRole("link", { name: "Data & Privacy" }).click();
  await c.locator("header").getByText("Data & Privacy").waitFor(T);
  await shoot("sidebar", "-submenu");
});
await step("sidebar collapses and expands", async () => {
  const c = cell("sidebar", "dashboard");
  await c.getByRole("button", { name: "Toggle sidebar" }).first().click();
  await settle(500);
  await shoot("sidebar", "-collapsed");
  await c.getByRole("button", { name: "Toggle sidebar" }).first().click();
  await settle(500);
});
await step("sidebar user menu Log out", async () => {
  await cell("sidebar", "dashboard").getByRole("button", { name: "Maya Lindqvist, user menu" }).click();
  await portal("dashboard").getByRole("menuitem", { name: /Log out/ }).click();
  await expectToast("dashboard", "Signed out");
});
await shoot("sidebar");
await clearToasts();

// ---------- 37 Breadcrumb ----------
await visit("breadcrumb");
await step("breadcrumb link", async () => {
  await cell("breadcrumb", "dashboard").getByRole("link", { name: "My Activity" }).click();
  await expectToast("dashboard", "Opening My Activity");
});
await shoot("breadcrumb");
await clearToasts();

// ---------- 38 Command menu ----------
await visit("command-menu");
await step("command menu by click, search, run", async () => {
  await cell("command-menu", "dashboard").getByRole("button", { name: /Search/ }).click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("combobox").fill("Northwind");
  await settle();
  await page.screenshot({ path: join(out, `${number("command-menu")}-command-menu-open.png`) });
  await page.keyboard.press("Enter");
  await expectToast("dashboard", "Opening Northwind pricing call");
});
await step("command menu by ⌘K, closes on Escape", async () => {
  await page.keyboard.press("Meta+k");
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("combobox").waitFor(T);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden", ...T });
});
await shoot("command-menu");
await clearToasts();

// ---------- 39 Data table ----------
await visit("data-table");
await step("table sort Longest first", async () => {
  const c = cell("data-table", "dashboard");
  await c.getByRole("button", { name: "Duration" }).click();
  await portal("dashboard").getByRole("menuitemradio", { name: "Longest first" }).click();
  await c.getByRole("row").nth(1).getByText("Thermodynamics lecture 9").waitFor(T);
});
await step("table next page", async () => {
  await cell("data-table", "dashboard").getByRole("button", { name: "Next page" }).click();
});
await step("table search and empty", async () => {
  const c = cell("data-table", "dashboard");
  await c.getByRole("searchbox", { name: "Search activity" }).fill("zzz");
  await c.getByRole("button", { name: "Clear search" }).waitFor(T);
  await shoot("data-table", "-empty");
  await c.getByRole("button", { name: "Clear search" }).click();
  await c.getByRole("searchbox", { name: "Search activity" }).fill("pricing");
  await c.getByText("Northwind pricing call").waitFor(T);
});
await step("table row menu and row click", async () => {
  const c = cell("data-table", "dashboard");
  await c.getByRole("button", { name: "Actions for Northwind pricing call" }).click();
  await portal("dashboard").getByRole("menuitem", { name: "Open" }).click();
  await expectToast("dashboard", "Opening Northwind pricing call");
  await c.getByRole("searchbox", { name: "Search activity" }).fill("");
  await c.getByText("Weekly product review").click();
  await expectToast("dashboard", "Opening Weekly product review");
});
await shoot("data-table");
await clearToasts();

// ---------- 40 Copy field ----------
await visit("copy-field");
await step("copy field copies", async () => {
  await cell("copy-field", "dashboard").getByRole("button", { name: "Copy account ID" }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  if (text !== "acct_7f3k2m9q4x") throw new Error(`clipboard holds ${text}`);
});
await shoot("copy-field");

// ---------- 41 Field ----------
await visit("field");
await step("field error on blur", async () => {
  const c = cell("field", "dashboard");
  await c.getByRole("textbox").focus();
  await c.getByRole("textbox").blur();
  await c.getByText("Enter a display name, then save again.").waitFor(T);
});
await shoot("field");

// ---------- Agent UI for Ask ----------
await visit("ask-thread");
await step("Ask turn: thinking, then web search, then the answer with sources", async () => {
  const c = cell("ask-thread", "desktop");
  await c.getByRole("button", { name: "Replay" }).click();
  await c.getByText("Thinking…").first().waitFor(T);
  await settle(900);
  await shoot("ask-thread", "-thinking");
  await c.getByText("Searching the web…").waitFor({ timeout: 8000 });
  await shoot("ask-thread", "-searching");
  await c.getByText("AI Response").waitFor({ timeout: 8000 });
  await c.getByText(/Thought for/).first().waitFor(T);
  await c.getByText(/2 sources/).waitFor({ timeout: 8000 });
});
await step("Ask answer copy and retry", async () => {
  const c = cell("ask-thread", "desktop");
  await c.getByRole("button", { name: "Copy" }).first().click();
  await expectToast("desktop", "Answer copied");
  await c.getByRole("button", { name: "Retry" }).click();
  await c.getByText("Thinking…").first().waitFor(T);
});
await step("Ask stop while streaming", async () => {
  const c = cell("ask-thread", "desktop");
  await c.getByRole("button", { name: /stop/i }).click();
  await c.getByText("Stopped.").or(c.getByText(/Thought for/)).first().waitFor(T);
});
await step("Ask composer sends a new question", async () => {
  const c = cell("ask-thread", "desktop");
  await c.getByRole("button", { name: "Replay" }).click();
  await c.getByText(/2 sources/).waitFor({ timeout: 12000 });
  await c.getByRole("textbox").fill("What should I say next?");
  await c.getByRole("textbox").press("Enter");
  await expectToast("desktop", "Question sent");
  await c.getByText(/2 sources/).waitFor({ timeout: 12000 });
});
await shoot("ask-thread");
await clearToasts();

await visit("assistant-message");
await step("answer copy, retry, error retry", async () => {
  const c = cell("assistant-message", "desktop");
  await c.getByRole("button", { name: "Copy" }).first().click();
  await expectToast("desktop", "Answer copied");
  await c.getByRole("button", { name: "Retry" }).first().click();
  await expectToast("desktop", "Asking again");
  await c.getByRole("button", { name: /2 sources/ }).first().click();
});
await shoot("assistant-message");
await clearToasts();

await visit("prompt-composer");
await step("composer submit then Stop", async () => {
  const c = cell("prompt-composer", "desktop");
  await c.getByRole("textbox").fill("What should I say next?");
  await c.getByRole("textbox").press("Enter");
  await expectToast("desktop", "Question sent");
  await c.getByRole("button", { name: /stop/i }).waitFor(T);
  await shoot("prompt-composer", "-streaming");
  await c.getByRole("button", { name: /stop/i }).click();
});
await step("composer model menu", async () => {
  await cell("prompt-composer", "desktop").getByRole("button", { name: /Model:/ }).click();
  try {
    await portal("desktop").getByText("Claude Haiku", { exact: true }).filter({ visible: true }).first().waitFor(T);
    await shoot("prompt-composer", "-model-menu");
  } finally {
    await page.keyboard.press("Escape");
  }
});
await shoot("prompt-composer");
await clearToasts();

await visit("model-select");
await step("model select picks Opus", async () => {
  await cell("model-select", "desktop").getByRole("button").first().click();
  const opus = portal("desktop").getByText("Claude Opus", { exact: true }).filter({ visible: true }).first();
  try {
    await opus.waitFor(T);
    await shoot("model-select", "-open");
    await opus.click();
  } catch (error) {
    await page.keyboard.press("Escape");
    throw error;
  }
  await cell("model-select", "desktop").getByText(/Opus/).waitFor(T);
});
await shoot("model-select");

await visit("reasoning");
await step("reasoning streams then collapses", async () => {
  const c = cell("reasoning", "desktop");
  await c.getByRole("button", { name: "Think again" }).click();
  await c.getByText("Thinking…").waitFor(T);
  await settle(800);
  await shoot("reasoning", "-streaming");
  await c.getByRole("button", { name: /Thought for/ }).waitFor({ timeout: 8000 });
  await settle(500);
  const expanded = await c.getByRole("button", { name: /Thought for/ }).getAttribute("aria-expanded");
  if (expanded !== "false") throw new Error(`did not collapse when done (aria-expanded ${expanded})`);
  await c.getByRole("button", { name: /Thought for/ }).click();
  await c.getByText(/Daniel mentioned a UK office/).waitFor(T);
});
await shoot("reasoning");

await visit("tool-call");
await step("web search runs, then shows its sources", async () => {
  const c = cell("tool-call", "desktop");
  await c.getByRole("button", { name: "Search again" }).click();
  await c.getByText("Searching the web…").waitFor(T);
  await shoot("tool-call", "-running");
  await c.getByRole("button", { name: /Searched the web/ }).click();
  await c.getByRole("link", { name: "Northwind opens London office" }).waitFor(T);
});
await step("dashboard tool call opens", async () => {
  await cell("tool-call", "dashboard").getByRole("button", { name: /Searched the web/ }).click();
});
await shoot("tool-call");

await visit("shimmer");
await step("shimmer follows the activity", async () => {
  await cell("shimmer", "desktop").getByRole("radio", { name: "Web" }).click();
  await cell("shimmer", "desktop").getByText("Searching the web…").waitFor(T);
});
await shoot("shimmer");

await visit("plan-checklist");
await step("plan checklist marked not used", () => cell("plan-checklist", "desktop").getByText("Not used").waitFor(T));
await shoot("plan-checklist");

// ---------- the dashboard column in dark ----------
await page.evaluate(() => window.scrollTo(0, 0));
await step("dashboard Dark toggle", async () => {
  await page.locator("[data-catalog-mode]", { hasText: "Dark" }).click();
  const dark = await cell("button", "dashboard").locator(".cat-scope").first().evaluate((el) => el.classList.contains("dark"));
  if (!dark) throw new Error("dashboard scope is not dark");
});
for (const id of ids) {
  if ((await cell(id, "dashboard").getAttribute("data-unused")) === null) {
    await visit(id);
    await shoot(id, "-dark");
  }
}
await step("dark dialog", async () => {
  await visit("dialog");
  await cell("dialog", "dashboard").getByRole("button", { name: "Delete" }).click();
  await settle(500);
  await shoot("dialog", "-delete-dark");
  await page.keyboard.press("Escape");
});
await step("dark menu", async () => {
  await visit("dropdown-menu");
  await cell("dropdown-menu", "dashboard").getByRole("button", { name: /Actions for/ }).click();
  await settle();
  await shoot("dropdown-menu", "-open-dark");
  await page.keyboard.press("Escape");
});
await page.screenshot({ path: join(out, "00-catalog-top.png") });

// ---------- the slider in the scene's Settings window ----------
await step("scene Settings slider drives every window", async () => {
  await page.goto(`${base}?v=2&still`);
  await page.locator('[data-slot="overlay-window"][data-window="ask"]').waitFor();
  await page.locator('[data-slot="settings-trigger"]').hover();
  const settings = page.locator('[data-slot="overlay-window"][data-window="settings"]');
  await settings.waitFor(T);
  const s = settings.getByRole("slider");
  await s.focus();
  await page.keyboard.press("Home");
  const bg = (name) =>
    page.locator(`[data-slot="overlay-window"][data-window="${name}"]`).evaluate((el) => getComputedStyle(el).backgroundColor);
  const clear = await bg("listen");
  await settle();
  await page.screenshot({ path: join(out, "scene-settings-0.png") });
  await page.keyboard.press("End");
  const solid = await bg("listen");
  await settle();
  await page.screenshot({ path: join(out, "scene-settings-100.png") });
  if (clear === solid) throw new Error(`Listen window background did not change (${clear})`);
  const blur = await page.locator('[data-slot="overlay-window"][data-window="listen"]').evaluate((el) => getComputedStyle(el).backdropFilter);
  if (!blur.includes("blur(20px)")) throw new Error(`blur is ${blur}`);
  await page.keyboard.press("Home");
  for (let i = 0; i < 11; i += 1) await page.keyboard.press("ArrowRight");
  await settle();
  await page.screenshot({ path: join(out, "scene-settings-55.png") });
});
await step("catalog link from the scene", async () => {
  await page.getByRole("link", { name: /Component catalog/ }).click();
  await page.locator("[data-catalog-section]").first().waitFor(T);
});

await browser.close();

console.log(`${steps} steps, ${ids.length} sections, screenshots in ${out}`);
console.log("Readability of the main line on the live glass (WCAG contrast, mean / worst 5% of pixels):");
for (const level of [0, 55, 100]) if (readability[level]) console.log(`  ${level}%: ${readability[level].mean} / ${readability[level].worst}`);
if (failures.length) console.log(`\nFailed steps:\n${failures.join("\n")}`);
if (problems.length) console.log(`\nConsole:\n${problems.join("\n")}`);
process.exit(failures.length || problems.length ? 1 : 0);
