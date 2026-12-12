// Steps for the Ask sections (Kosmos agent components as Ask would use them). Called by catalog-screens.mjs.
export default async function run({ page, step, cell, portal, settle, expectToast, clearToasts, visit, shoot, T }) {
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
  await step("Ask answer has no thumbs, shows the model, locks the model chip", async () => {
    const c = cell("ask-thread", "desktop");
    if ((await c.getByRole("button", { name: /Good answer|Bad answer/ }).count()) !== 0) throw new Error("thumbs drawn");
    await c.getByText("Sonnet 5.5").first().waitFor(T);
    const chip = c.getByRole("button", { name: /Model: Sonnet 5\.5/ });
    if ((await chip.getAttribute("title")) !== "Start a new chat to change the model") throw new Error("chip not locked");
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
    if ((await c.getByRole("button", { name: /Good answer|Bad answer/ }).count()) !== 0) throw new Error("thumbs drawn");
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
  await step("composer model menu with five efforts", async () => {
    await cell("prompt-composer", "desktop").getByRole("button", { name: /Model:/ }).click();
    try {
      await portal("desktop").getByText("Haiku 5.5", { exact: true }).filter({ visible: true }).first().waitFor(T);
      await portal("desktop").getByRole("radio", { name: "Max" }).filter({ visible: true }).click();
      await settle(300);
      await shoot("prompt-composer", "-model-menu");
    } finally {
      await page.keyboard.press("Escape");
    }
    await cell("prompt-composer", "desktop").getByText("Max").first().waitFor(T);
  });
  await step("composer memory ring: tooltip, then Start new chat past 80%", async () => {
    const c = cell("prompt-composer", "desktop");
    if ((await c.getByRole("button", { name: "Start new chat" }).count()) !== 0) throw new Error("action shown at 45%");
    await c.getByRole("button", { name: /Context usage, 45% full/ }).hover();
    await portal("desktop").getByText("Chat uses 45% of the model's memory. A new chat costs less.").waitFor(T);
    await shoot("prompt-composer", "-memory");
    await c.getByRole("radio", { name: "86%" }).click();
    await c.getByRole("button", { name: /Context usage, 86% full/ }).hover();
    await portal("desktop").getByText("Chat uses 86% of the model's memory. A new chat costs less.").waitFor(T);
    await shoot("prompt-composer", "-memory-full");
    await c.getByRole("button", { name: "Start new chat" }).click();
    await expectToast("desktop", "New chat");
    await c.getByRole("button", { name: /Context usage, 45% full/ }).waitFor(T);
  });
  await step("composer on the free plan locks Fable and Opus", async () => {
    const c = cell("prompt-composer", "desktop");
    await c.getByRole("radio", { name: "Free" }).click();
    await c.getByRole("button", { name: /Model:/ }).click();
    try {
      const opus = portal("desktop").getByRole("menuitemradio", { name: /Opus 5\.5/ }).filter({ visible: true });
      await opus.waitFor(T);
      if ((await opus.getAttribute("aria-disabled")) !== "true") throw new Error("Opus not locked");
    } finally {
      await page.keyboard.press("Escape");
    }
  });
  await shoot("prompt-composer");
  await clearToasts();

  await visit("model-select");
  await step("model select: Opus locked on Free, picked on Pro", async () => {
    const c = cell("model-select", "desktop");
    await c.getByRole("button", { name: /Model:/ }).first().click();
    try {
      const opus = portal("desktop").getByRole("menuitemradio", { name: /Opus 5\.5/ }).filter({ visible: true });
      await opus.waitFor(T);
      if ((await opus.getAttribute("aria-disabled")) !== "true") throw new Error("Opus not locked on Free");
      await shoot("model-select", "-open");
    } finally {
      await page.keyboard.press("Escape");
    }
    await c.getByRole("radio", { name: "Pro" }).click();
    await c.getByRole("button", { name: /Model:/ }).first().click();
    const opus = portal("desktop").getByRole("menuitemradio", { name: /Opus 5\.5/ }).filter({ visible: true });
    try {
      await opus.click();
    } catch (error) {
      await page.keyboard.press("Escape");
      throw error;
    }
    await c.getByText("Opus 5.5").first().waitFor(T);
    const locked = c.getByRole("button", { name: /start a new chat to change the model/i });
    if (!(await locked.isDisabled())) throw new Error("locked chip opens");
  });
  await shoot("model-select");

  await visit("ai-picker");
  await step("AI picker: free plan locks Fable and Opus with Upgrade", async () => {
    const c = cell("ai-picker", "desktop");
    if ((await c.getByRole("radio", { name: "Fable 5.2" }).getAttribute("aria-disabled")) !== "true") throw new Error("Fable not locked");
    await c.getByRole("button", { name: "Upgrade to use Fable 5.2" }).waitFor(T);
    await c.getByRole("button", { name: "Upgrade to use Opus 5.5" }).click();
    await expectToast("desktop", "Opens the pricing page");
  });
  await step("AI picker: pick Haiku and Max effort", async () => {
    const c = cell("ai-picker", "desktop");
    await c.getByRole("radio", { name: "Haiku 5.5" }).click();
    await c.getByRole("radio", { name: "Max" }).click();
    await c.getByText("Max uses far more Credits.").waitFor(T);
    await c.getByRole("button", { name: /Model: Haiku 5\.5.*Max effort/ }).first().waitFor(T);
  });
  await shoot("ai-picker", "-max");
  await step("AI picker: save fails, then Pro unlocks Fable", async () => {
    const c = cell("ai-picker", "desktop");
    await c.getByRole("button", { name: "Save fails" }).click();
    await c.getByText("Could not save your choice. Try again.").waitFor(T);
    await shoot("ai-picker", "-save-failed");
    await c.getByRole("button", { name: "Saved" }).click();
    await c.getByRole("radio", { name: "Pro" }).click();
    await c.getByRole("radio", { name: "Fable 5.2" }).click();
    await c.getByRole("radio", { name: "Medium (Recommended)" }).click();
    if ((await c.getByRole("button", { name: /^Upgrade/ }).count()) !== 0) throw new Error("Upgrade on Pro");
  });
  await step("AI picker: chip closes the panel; the locked chip says why", async () => {
    const c = cell("ai-picker", "desktop");
    const chips = c.getByRole("button", { name: /Model: Fable 5\.2/ });
    if ((await chips.nth(1).getAttribute("title")) !== "Start a new chat to change the model") throw new Error("locked title");
    await chips.first().click();
    await c.getByRole("radiogroup", { name: "Model" }).waitFor({ state: "detached", timeout: 4000 });
    await shoot("ai-picker", "-closed");
    await chips.first().click();
    await c.getByRole("radiogroup", { name: "Model" }).waitFor(T);
  });
  await shoot("ai-picker");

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

}
