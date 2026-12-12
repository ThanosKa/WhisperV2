// Steps for the listen sections. Called by catalog-screens.mjs with its helpers.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The real texts, read from the app itself, so a drifted copy in the catalog fails here.
const src = (path) => readFileSync(fileURLToPath(new URL(`../../../../src/${path}`, import.meta.url)), "utf8");
const failureTexts = [...new Set([...src("renderer/shared/agent-failure.ts").matchAll(/text:\s*"([^"]+)"/g)].map((m) => m[1]))];
const followUps = ["📝 Show summary", "✅ Generate action items", "✉️ Draft a follow-up email"]; // DEFAULT_FOLLOW_UPS, reversed by flatten()
for (const text of [...followUps, "✨ What should I say next?", "💬 Suggest follow-up questions"])
  if (!src("shared/summary-prompts.ts").includes(`"${text}"`)) throw new Error(`summary-prompts.ts has no "${text}"`);

export default async function run({ page, step, visit, shoot, cell, portal, settle, expectToast, clearToasts, T }) {
  const fail = (message) => {
    throw new Error(message);
  };
  const expectText = async (locator, want) => {
    const got = (await locator.innerText(T)).trim();
    if (want instanceof RegExp ? !want.test(got) : got !== want) fail(`expected ${want}, got "${got}"`);
    return got;
  };
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

  // ---------- Listen window ----------
  const lw = cell("listen-window", "desktop");
  const title = lw.locator('[data-slot="listen-title"]');
  const copyButton = lw.getByRole("button", { name: "Copy", exact: true });
  const dots = lw.locator('[data-slot="listening-dots"]');
  await visit("listen-window");
  await step("listen: insights view reads Live insights", () => expectText(title, "Live insights"));
  await shoot("listen-window", "-insights");
  await step("listen: hover Copy says Copy Analysis, click flips to the check", async () => {
    await copyButton.hover();
    await expectText(title, "Copy Analysis");
    await copyButton.click();
    await lw.locator('[aria-label="Copy"][data-copied]').waitFor(T);
    if (!(await clipboard()).startsWith("Current Summary:\n• ")) fail("clipboard is not the analysis text");
  });
  await shoot("listen-window", "-copied");
  await page.mouse.move(5, 500);
  await step("listen: Show Transcript, Listening mm:ss ticks, dots show", async () => {
    await lw.getByRole("button", { name: "Show Transcript" }).click();
    await lw.getByRole("button", { name: "Show Insights" }).waitFor(T);
    const first = await expectText(title, /^Listening \d\d:\d\d$/);
    await dots.waitFor(T);
    await settle(1200);
    const second = await expectText(title, /^Listening \d\d:\d\d$/);
    if (first === second) fail(`timer did not tick (${first})`);
  });
  await shoot("listen-window", "-transcript");
  await step("listen: hover Copy says Copy Transcript and hides the dots", async () => {
    await copyButton.hover();
    await expectText(title, "Copy Transcript");
    await dots.waitFor({ state: "detached", timeout: 2000 });
    await settle(1600); // the analysis copy's check resets after 1.5 s
    await copyButton.click();
    await lw.locator('[aria-label="Copy"][data-copied]').waitFor(T);
    if (!(await clipboard()).startsWith("Them: Thanks for making time.")) fail("clipboard is not the transcript text");
  });
  await page.mouse.move(5, 500);
  await step("listen: preset select lists the real presets", async () => {
    await lw.getByRole("combobox", { name: "Analysis preset" }).click();
    await portal("desktop").getByRole("option").first().waitFor(T);
    const names = await portal("desktop").getByRole("option").allInnerTexts();
    const want = ["Customer Support", "Meetings", "Recruiting", "Sales", "School"];
    if (names.map((n) => n.trim()).join("|") !== want.join("|")) fail(`options: ${names.join(", ")}`);
    await shoot("listen-window", "-presets");
    await portal("desktop").getByRole("option", { name: "Recruiting" }).click();
    await expectText(lw.getByRole("combobox", { name: "Analysis preset" }), "Recruiting");
  });
  await step("listen: Pause stops the clock and the dots", async () => {
    await lw.getByRole("button", { name: "Pause" }).click();
    await expectText(lw.locator('[data-slot="session-status"]'), "Session paused");
    await dots.waitFor({ state: "detached", timeout: 2000 });
    const first = await title.innerText();
    await settle(1200);
    if ((await title.innerText()) !== first) fail("timer kept running while paused");
  });
  await shoot("listen-window", "-paused");
  await step("listen: paused insights show Follow-Ups", async () => {
    await lw.getByRole("button", { name: "Show Insights" }).click();
    await lw.getByText("Follow-Ups", { exact: true }).waitFor(T);
  });
  await step("listen: Resume runs again, End then New session resets", async () => {
    await lw.getByRole("button", { name: "Resume" }).click();
    await expectText(lw.locator('[data-slot="session-status"]'), "Session running");
    await lw.getByText("Follow-Ups", { exact: true }).waitFor({ state: "detached", timeout: 2000 });
    await lw.getByRole("button", { name: "End" }).click();
    await expectText(lw.locator('[data-slot="session-status"]'), "Session ended");
    await lw.getByRole("button", { name: "New session" }).click();
    await lw.getByText("Insights will appear here").waitFor(T);
  });
  await shoot("listen-window", "-new-session");
  await step("listen: after 2 s the default actions show", async () => {
    await lw.getByText("• No insights yet").waitFor(T);
    await expectText(lw.locator('[data-slot="insights-title"]'), "Summary Insights");
    await lw.getByRole("button", { name: "✨ What should I say next?" }).waitFor(T);
  });
  await shoot("listen-window", "-waiting");
  await step("listen: new session transcript waits for speech", async () => {
    await lw.getByRole("button", { name: "Show Transcript" }).click();
    await lw.getByText("Waiting for speech").waitFor(T);
    await expectText(title, /^Listening 00:0\d$/);
  });
  await step("listen: Show notice fills the slot above the content", async () => {
    await lw.getByRole("button", { name: "Show notice" }).click();
    await expectText(lw.getByRole("alert"), "Live insights could not update. Whisper tries again as the call goes on.");
  });
  await shoot("listen-window", "-notice");
  await page.mouse.move(5, 500);
  await clearToasts();

  // ---------- Transcript ----------
  const tr = cell("transcript", "desktop");
  const bubbles = tr.locator('[data-slot="transcript-bubble"]');
  await visit("transcript");
  await step("transcript: them left, me right", async () => {
    const them = await bubbles.first().boundingBox();
    const me = await tr.locator('[data-speaker="me"]').first().boundingBox();
    if (!them || !me || me.x + me.width <= them.x + them.width) fail("me bubble is not to the right");
  });
  await shoot("transcript");
  await step("transcript: hover a bubble shows Copy message, click flips to the check", async () => {
    await bubbles.first().hover();
    const copy = bubbles.first().getByRole("button", { name: "Copy message" });
    await copy.hover();
    await portal("desktop").getByText("Copy message").waitFor(T);
    await shoot("transcript", "-hover");
    await copy.click();
    await bubbles.first().locator("[data-copied]").waitFor(T);
    if (!(await clipboard()).startsWith("Thanks for making time.")) fail("clipboard is not the message");
  });
  await page.mouse.move(5, 500);
  const full = "Nine working days. The CFO wants five by the end of Q2, and that's the number I get judged on.";
  await step("transcript: a partial grows in the open bubble, then finalizes", async () => {
    await tr.getByRole("button", { name: "Stream the next line" }).click();
    await settle(700);
    const partial = (await bubbles.last().innerText()).trim();
    if (!full.startsWith(partial) || partial === full) fail(`partial "${partial}"`);
    await shoot("transcript", "-partial");
    await tr.getByRole("button", { name: "Stream the next line" }).waitFor({ timeout: 6000 });
    await expectText(bubbles.last(), full);
    if ((await bubbles.last().getAttribute("data-speaker")) !== "them") fail("streamed bubble on the wrong side");
  });
  await shoot("transcript", "-final");
  await step("transcript: new session shows Waiting for speech", async () => {
    await tr.getByRole("button", { name: "New session" }).click();
    await tr.getByText("Waiting for speech").waitFor(T);
  });
  await shoot("transcript", "-empty");

  // ---------- Live insights ----------
  const ins = cell("insights", "desktop");
  const insTitle = ins.locator('[data-slot="insights-title"]');
  await visit("insights");
  await step("insights: live sales reads Sales Insights with both action lists", async () => {
    await expectText(insTitle, "Sales Insights");
    await ins.getByRole("button", { name: /^❗❗ Objection: / }).waitFor(T);
    await ins.getByRole("button", { name: "💬 Suggest follow-up questions" }).waitFor(T);
    await ins.getByText("Click to ask Whisper").waitFor(T);
  });
  await shoot("insights", "-live");
  await step("insights: clicking an action names what Ask gets", async () => {
    await ins.getByRole("button", { name: "✨ What should I say next?" }).click();
    await expectToast("desktop", "✨ What should I say next?");
    await ins.getByRole("button", { name: /^📘 Define SOC 2 Type II$/ }).click();
    await expectToast("desktop", "📘 Define SOC 2 Type II");
  });
  await clearToasts();
  for (const [preset, want] of [
    ["Customer Support", "Support Insights"],
    ["Meetings", "Meeting Introduction"],
    ["Recruiting", "Recruiting Insights"],
    ["School", "Educational Insights"],
    ["Sales", "Sales Insights"],
  ]) {
    await step(`insights: ${preset} payload titles ${want}`, async () => {
      await ins.getByRole("combobox", { name: "Insight preset" }).click();
      await portal("desktop").getByRole("option", { name: preset }).click();
      await expectText(insTitle, want);
      if (preset === "School") await shoot("insights", "-school");
    });
  }
  await step("insights: after the call adds the three Follow-Ups", async () => {
    await ins.getByRole("radio", { name: "After call" }).click();
    await ins.getByText("Follow-Ups", { exact: true }).waitFor(T);
    const buttons = await ins.locator('[data-section="followups"] ~ div button').allInnerTexts();
    if (buttons.map((b) => b.trim()).join("|") !== followUps.join("|")) fail(`follow-ups: ${buttons.join(", ")}`);
    await ins.getByRole("button", { name: "📝 Show summary" }).click();
    await expectToast("desktop", "📝 Show summary");
  });
  await shoot("insights", "-after-call");
  await clearToasts();
  await step("insights: no insight yet shows Summary Insights and the defaults", async () => {
    await ins.getByRole("radio", { name: "No insight" }).click();
    await expectText(insTitle, "Summary Insights");
    await ins.getByText("• No insights yet").waitFor(T);
  });
  await shoot("insights", "-waiting");
  await step("insights: empty", async () => {
    await ins.getByRole("radio", { name: "Empty" }).click();
    await ins.getByText("Insights will appear here").waitFor(T);
  });
  await shoot("insights", "-empty");

  // ---------- Failure notice ----------
  const fn = cell("failure-notice", "desktop");
  const picker = fn.getByRole("combobox", { name: "Failure" });
  await visit("failure-notice");
  const shown = new Set();
  const count = await step("failure: picker lists 13 variants", async () => {
    await picker.click();
    await portal("desktop").getByRole("option").first().waitFor(T);
    const n = await portal("desktop").getByRole("option").count();
    await page.keyboard.press("Escape");
    await portal("desktop").getByRole("option").first().waitFor({ state: "detached", timeout: 2000 });
    if (n !== 13) fail(`${n} options`);
  });
  void count;
  const shots = { 0: "-ask-credits", 4: "-ask-context-full", 7: "-ask-signed-out", 9: "-listen-context-full", 10: "-listen-retry", 11: "-stopped-credits", 12: "-stopped-daily" };
  for (let i = 0; i < 13; i += 1) {
    await step(`failure: variant ${i + 1} shows its text and its action`, async () => {
      await picker.click();
      await portal("desktop").getByRole("option").nth(i).click();
      await settle(150);
      const alert = fn.getByRole("alert");
      const text = (await alert.locator('[data-slot="alert-description"]').innerText(T)).trim();
      shown.add(text);
      const action = alert.getByRole("button");
      if ((await action.count()) > 0) {
        const label = (await action.innerText()).trim();
        await action.click();
        const toasts = { "Buy Credits": "Opening Buy Credits", Upgrade: "Opening pricing", "New chat": "New chat started", "Sign in": "Opening sign-in in the browser" };
        if (!toasts[label]) fail(`unknown action ${label}`);
        await expectToast("desktop", toasts[label]);
      }
      if (shots[i]) await shoot("failure-notice", shots[i]);
      await clearToasts();
    });
  }
  await step("failure: every text in agent-failure.ts is shown, word for word", async () => {
    const missing = failureTexts.filter((t) => !shown.has(t));
    if (missing.length) fail(`missing: ${missing.join(" / ")}`);
  });
}
