// Steps for the windows sections. Called by catalog-screens.mjs with its helpers.
export default async function run({ page, step, visit, shoot, cell, expectToast, clearToasts, settle, T }) {
  const pick = (id, group, option) =>
    cell(id, "desktop").getByRole("radiogroup", { name: group }).getByRole("radio", { name: option, exact: true }).click();
  const button = (id, name) => cell(id, "desktop").getByRole("button", { name, exact: true });
  // Text inside the window itself, not the States panel beside it.
  const windows = { "plan-window": "Plan", "recovery-toast": "Recovery toast", "screenshot-preview": "Screenshot", "settings-window": "Settings" };
  const win = (id) => cell(id, "desktop").getByRole("region", { name: windows[id], exact: true });
  const text = (id, value) => win(id).getByText(value, { exact: true }).first();
  const hidden = () => cell("recovery-toast", "desktop").getByText("Hidden", { exact: true });
  const gone = (locator) => locator.waitFor({ state: "detached", ...T });

  // ---------- Plan ----------
  const plan = "plan-window";
  await visit(plan);
  await step("plan: Free shows its balance, lines, Upgrade", async () => {
    await text(plan, "532 Credits").waitFor(T);
    await text(plan, "Free plan").waitFor(T);
    await button(plan, "Upgrade").click();
    await expectToast("desktop", "Opens https://www.app-whisper.com/pricing");
    await button(plan, "Buy Credits").click();
    await expectToast("desktop", "Opens https://www.app-whisper.com/settings");
  });
  await shoot(plan, "-free");
  await clearToasts();
  for (const [option, label, balance] of [
    ["Pro", "Pro plan", "1,112 Credits"],
    ["Pro Plus", "Pro Plus plan", "2,240 Credits"],
    ["Ultra", "Ultra plan", "6,600 Credits"],
  ]) {
    await step(`plan: ${option} drops Upgrade`, async () => {
      await pick(plan, "Plan", option);
      await text(plan, label).waitFor(T);
      await text(plan, balance).waitFor(T);
      if (await button(plan, "Upgrade").count()) throw new Error("Upgrade still shown");
    });
    await shoot(plan, `-${option.toLowerCase().replace(" ", "-")}`);
  }
  await step("plan: no plan keeps only Buy Credits", async () => {
    await pick(plan, "Plan", "None");
    await gone(text(plan, "Ultra plan"));
  });
  await shoot(plan, "-no-plan");
  await step("plan: Credits not available", async () => {
    await pick(plan, "Plan", "Free");
    await pick(plan, "Credits", "Not available");
    await text(plan, "Your Credits balance is not available right now.").waitFor(T);
  });
  await shoot(plan, "-no-credits");
  await step("plan: loading", async () => {
    await pick(plan, "User state", "Loading");
    await text(plan, "Loading…").waitFor(T);
  });
  await shoot(plan, "-loading");

  // ---------- Recovery toast ----------
  const toast = "recovery-toast";
  await visit(toast);
  await step("toast: shown with the session title", () => text(toast, '"Northwind pricing call"').waitFor(T));
  await shoot(toast, "-shown");
  await step("toast: an empty title reads Session", async () => {
    await pick(toast, "Title", "Empty");
    await text(toast, '"Session"').waitFor(T);
  });
  await step("toast: Resume spins, then a failure brings it back", async () => {
    await pick(toast, "Resume", "Fails");
    await button(toast, "Resume").click();
    if (!(await button(toast, "Resume").isDisabled())) throw new Error("Resume not disabled while resuming");
  });
  await shoot(toast, "-resuming");
  await step("toast: Resume enabled again after the failure", () =>
    page.waitForFunction(
      () => !document.querySelector('[data-catalog-section="recovery-toast"] [aria-label="Resume"]')?.hasAttribute("disabled"),
      null,
      T,
    ),
  );
  await step("toast: Resume with a lease fades it out", async () => {
    await pick(toast, "Resume", "Gets a lease");
    await button(toast, "Resume").click();
    await hidden().waitFor(T);
  });
  await shoot(toast, "-hidden");
  await step("toast: × fades it out", async () => {
    await button(toast, "Send recovery:show-toast").click();
    await button(toast, "×").click();
    await hidden().waitFor(T);
  });
  await step("toast: Finalize hides it", async () => {
    await button(toast, "Send recovery:show-toast").click();
    await button(toast, "Finalize").click();
    await hidden().waitFor(T);
    await button(toast, "Send recovery:show-toast").click();
  });

  // ---------- Screenshot ----------
  const shot = "screenshot-preview";
  await visit(shot);
  await step("screenshot: the capture", () => cell(shot, "desktop").getByRole("img", { name: "Screenshot" }).waitFor(T));
  await shoot(shot, "-loaded");
  await step("screenshot: before the data arrives", async () => {
    await pick(shot, "Capture", "None yet");
    await text(shot, "Loading screenshot...").waitFor(T);
  });
  await shoot(shot, "-loading");

  // ---------- Settings ----------
  const settings = "settings-window";
  const chip = () => cell(settings, "desktop").getByRole("button", { name: /^Model:/ });
  const model = (name) => cell(settings, "desktop").getByRole("radiogroup", { name: "Listen model" }).getByRole("radio", { name });
  await visit(settings);
  await step("settings: signed in with email and Credits", async () => {
    await text(settings, "Account: alex@ledgerline.example").waitFor(T);
    await text(settings, "532 Credits").waitFor(T);
    await text(settings, "Version 1.7.0").waitFor(T);
  });
  await shoot(settings, "-signed-in");
  await step("settings: Buy Credits", async () => {
    await button(settings, "Buy Credits").click();
    await expectToast("desktop", "Opens https://www.app-whisper.com/settings");
  });
  await step("settings: Listen model chip opens the panel, Fable and Opus locked on Free", async () => {
    await chip().click();
    await model(/Fable 5\.2/).waitFor(T);
    if (!(await model(/Opus 5\.5/).isDisabled())) throw new Error("Opus not locked on Free");
    await cell(settings, "desktop").getByRole("button", { name: "Upgrade to use Fable 5.2" }).click();
    await expectToast("desktop", "Opens https://www.app-whisper.com/pricing");
  });
  await shoot(settings, "-picker-free");
  await clearToasts();
  await step("settings: pick Sonnet 5.5 and Max effort", async () => {
    await model(/Sonnet 5\.5/).click();
    await cell(settings, "desktop").getByRole("radio", { name: "Max", exact: true }).click();
    await text(settings, "Max uses far more Credits.").waitFor(T);
    await chip().filter({ hasText: "Sonnet 5.5" }).waitFor(T);
  });
  await step("settings: Pro unlocks Opus 5.5, then a failed save", async () => {
    await pick(settings, "Plan", "Pro");
    await model(/Opus 5\.5/).click();
    await chip().filter({ hasText: "Opus 5.5" }).waitFor(T);
    await pick(settings, "AI settings", "Save failed");
    await text(settings, "Could not save your choice. Try again.").waitFor(T);
  });
  await shoot(settings, "-picker-pro");
  await step("settings: AI settings failed shows the notice, no chip", async () => {
    await pick(settings, "AI settings", "Failed");
    await text(settings, "Whisper could not reach the server. Send your question again.").waitFor(T);
    if (await chip().count()) throw new Error("chip still shown");
  });
  await shoot(settings, "-picker-failed");
  await step("settings: AI settings loading hides the row", async () => {
    await pick(settings, "AI settings", "Loading");
    await gone(text(settings, "Listen model"));
    await pick(settings, "AI settings", "Read");
    await chip().click();
  });
  await step("settings: Stealth Mode and error reports switch off", async () => {
    const stealth = cell(settings, "desktop").getByRole("switch", { name: "Stealth Mode" });
    const reports = cell(settings, "desktop").getByRole("switch", { name: "Send error reports" });
    await stealth.click();
    await reports.click();
    if ((await stealth.getAttribute("aria-checked")) !== "false") throw new Error("Stealth still on");
    if ((await reports.getAttribute("aria-checked")) !== "false") throw new Error("error reports still on");
  });
  await step("settings: three displays, pick the third", async () => {
    await pick(settings, "Displays", "3");
    const lg = cell(settings, "desktop").getByRole("button", { name: /^LG HDR 4K/ });
    await lg.click();
    if ((await lg.getAttribute("aria-pressed")) !== "true") throw new Error("display not picked");
  });
  await step("settings: Windows key caps", async () => {
    await pick(settings, "Keys", "Windows");
    await cell(settings, "desktop").getByText("Ctrl", { exact: true }).first().waitFor(T);
  });
  await step("settings: update failed", async () => {
    await pick(settings, "Update", "Error");
    await text(settings, "· Update failed").waitFor(T);
  });
  await shoot(settings, "-switches-displays");
  await step("settings: error reports not read disables the switch", async () => {
    await pick(settings, "Error reports", "Not read");
    if (!(await cell(settings, "desktop").getByRole("switch", { name: "Send error reports" }).isDisabled())) throw new Error("switch enabled");
  });
  await step("settings: one display hides Monitor display", async () => {
    await pick(settings, "Displays", "1");
    await gone(text(settings, "Monitor display"));
  });
  await step("settings: version loading", async () => {
    await pick(settings, "Update", "Loading");
    await text(settings, "Version Loading…").waitFor(T);
  });
  await step("settings: update downloaded shows Update & Restart", async () => {
    await pick(settings, "Update", "Ready");
    await button(settings, "Update & Restart").click();
    await expectToast("desktop", "Installs the update and restarts Whisper");
  });
  await step("settings: an install that fails", async () => {
    await pick(settings, "Update", "Install fails");
    await button(settings, "Update & Restart").click();
    await expectToast("desktop", "Failed to install update. Please try again.");
  });
  await clearToasts();
  await step("settings: Credits not available, no email", async () => {
    await pick(settings, "Credits", "Not available");
    await pick(settings, "Account", "No email");
    await text(settings, "Not available").waitFor(T);
    await text(settings, "Account: Logged In").waitFor(T);
  });
  await shoot(settings, "-no-credits-update");
  for (const [name, toastText] of [
    ["Personalize / Meeting Notes", "Opens the Personalize page"],
    ["← Move", "Moves Whisper one step left"],
    ["Move →", "Moves Whisper one step right"],
    ["Quit", "Quits Whisper"],
    ["View Onboarding", "Shows the permission onboarding"],
    ["Open Whisper Storage", "Opens Whisper's data folder"],
  ]) {
    await step(`settings: ${name}`, async () => {
      await button(settings, name).click();
      await expectToast("desktop", toastText);
    });
  }
  await clearToasts();
  await step("settings: Logout shows its dots, then signs out", async () => {
    await button(settings, "Logout").click();
    await settle(300);
  });
  await shoot(settings, "-logging-out");
  await step("settings: signed out after Logout", async () => {
    await text(settings, "Account: Not Logged In").waitFor(T);
    if (await text(settings, "Credits").count()) throw new Error("Credits still shown");
    await button(settings, "Login").click();
    await expectToast("desktop", "Opens sign-in in the browser");
  });
  await shoot(settings, "-signed-out");
  await clearToasts();
  await step("settings: loading", async () => {
    await pick(settings, "Account", "Loading");
    await text(settings, "Loading…").waitFor(T);
  });
  await shoot(settings, "-loading");
}
