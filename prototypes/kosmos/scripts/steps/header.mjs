// Steps for the header sections. Called by catalog-screens.mjs with its helpers.
export default async function run({ page, step, visit, shoot, cell, portal, settle, expectToast, clearToasts, T }) {
  // ---------- First run ----------
  const run = cell("first-run", "desktop");
  const win = run.locator('[aria-label="Permission window"]');
  const radio = (group, name) => run.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio", { name, exact: true });
  const button = (name) => run.getByRole("button", { name, exact: true });
  const expectDisabled = async (locator, disabled) => {
    await locator.waitFor(T);
    const is = await locator.evaluate((el) => el.hasAttribute("data-disabled") || el.disabled);
    if (is !== disabled) throw new Error(`expected ${disabled ? "disabled" : "enabled"}`);
  };

  await visit("first-run");
  await step("first run opens on the sign-in bar", async () => {
    await expectDisabled(button("Open browser to login"), false);
    if (await button("Reset login").count()) throw new Error("Reset login shown before a login");
  });
  await shoot("first-run", "-signin");

  await step("Open browser to login waits: dots, disabled, Reset login", async () => {
    await button("Open browser to login").click();
    await expectDisabled(button("Open browser to login"), true);
    await run.locator('[data-slot="login-dots"]').waitFor(T);
    await button("Reset login").waitFor(T);
  });
  await shoot("first-run", "-signin-waiting");

  await step("Reset login returns the bar to idle", async () => {
    await button("Reset login").click();
    await expectDisabled(button("Open browser to login"), false);
    await button("Reset login").waitFor({ state: "detached", ...T });
  });

  await step("browser sign-in leads to Permissions", async () => {
    await button("Open browser to login").click();
    await button("Finish sign-in in the browser").click();
    await win.getByRole("heading", { name: "Permissions" }).waitFor(T);
    await win.getByText("Give Whisper access to see and hear your screen for the best experience.").waitFor(T);
    await button("Request...").waitFor(T);
    await button("Open").waitFor(T);
    await expectDisabled(button("Next"), false);
    if (await button("Back").count()) throw new Error("Back shown on the first step");
  });
  await shoot("first-run", "-permissions");

  await step("denied rows keep Request... and Open, with no denied text", async () => {
    await radio("Microphone", "Denied").click();
    await radio("Screen", "Denied").click();
    await button("Request...").waitFor(T);
    await button("Open").waitFor(T);
    if (await win.getByText(/denied/i).count()) throw new Error("the window shows a denied message");
    await run.getByText("The real app has no denied message.", { exact: false }).waitFor(T);
  });
  await step("denied microphone: Request... changes nothing", async () => {
    await button("Request...").click();
    await expectToast("desktop", "Nothing happens");
    await button("Request...").waitFor(T);
  });
  await shoot("first-run", "-permissions-denied");
  await clearToasts();

  await step("Open opens System Settings, Screen Recording turns granted", async () => {
    await button("Open").click();
    await expectToast("desktop", "Opens System Settings > Screen Recording");
    await expectDisabled(button("Granted"), true);
    await win.locator('[data-slot="permission-row"][data-granted]').getByText("Screen Recording").waitFor(T);
  });
  await shoot("first-run", "-permissions-granted");
  await clearToasts();

  await step("microphone not asked: Request... grants, Ready to Go", async () => {
    await radio("Microphone", "Not asked").click();
    await button("Request...").click();
    await win.getByRole("heading", { name: "Ready to Go" }).waitFor(T);
    await win.getByText("All permissions have been granted successfully.").waitFor(T);
    const granted = await win.getByText("Access granted").count();
    if (granted !== 2) throw new Error(`${granted} rows say Access granted`);
  });
  await shoot("first-run", "-ready");

  await step("Next goes to Commands We Love with the keycaps", async () => {
    await button("Next").click();
    await win.getByRole("heading", { name: "Commands We Love" }).waitFor(T);
    for (const title of ["Show / Hide", "Ask Anything", "Move"]) await win.getByText(title, { exact: true }).waitFor(T);
    const caps = await win.locator('[data-slot="command-row"] kbd[data-slot="kbd"]').allTextContents();
    if (caps.join(" ") !== "⌘ \\ ⌘ ↵ ⌘ ← →") throw new Error(`keycaps ${caps.join(" ")}`);
    await button("Back").waitFor(T);
  });
  await step("signed in with both granted: Continue", async () => {
    await expectDisabled(button("Continue"), false);
    await button("Continue").click();
    await expectToast("desktop", "Whisper would show the header");
  });
  await clearToasts();
  await step("signed out: Login", async () => {
    await radio("Account", "Signed out").click();
    await expectDisabled(button("Login"), false);
  });
  await shoot("first-run", "-commands");
  await step("Login opens the sign-in bar already waiting", async () => {
    await button("Login").click();
    await expectDisabled(button("Open browser to login"), true);
    await button("Reset login").waitFor(T);
  });
  await step("Continue is disabled until both are granted", async () => {
    await radio("Step", "Permissions").click();
    await button("Request...").waitFor(T);
    await radio("Step", "Commands").click();
    await radio("Account", "Signed in").click();
    await expectDisabled(button("Continue"), true);
  });
  await step("Back returns to Permissions", async () => {
    await button("Back").click();
    await win.getByRole("heading", { name: "Permissions" }).waitFor(T);
  });
  await step("step picker reaches Ready directly", async () => {
    await radio("Step", "Ready").click();
    await win.getByRole("heading", { name: "Ready to Go" }).waitFor(T);
  });
  await step("Close application: title, label and quit toast", async () => {
    const close = button("Close application");
    if ((await close.getAttribute("title")) !== "Close application") throw new Error("no title");
    await close.click();
    await expectToast("desktop", "Whisper would quit");
  });
  await clearToasts();

  // ---------- Header ----------
  const bar = cell("control-bar", "desktop");
  const header = bar.locator('[aria-label="Header"]');
  const hb = (name) => header.getByRole("button", { name, exact: true });
  const barRadio = (group, name) => bar.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio", { name, exact: true });
  const listen = header.locator('[data-slot="listen-button"]');

  await visit("control-bar");
  await step("header starts before a session, free plan", async () => {
    await hb("Upgrade to Pro").waitFor(T);
    await hb("Listen").waitFor(T);
    for (const name of ["Show / Hide", "Ask", "Settings"]) await header.getByRole("button", { name }).waitFor(T);
    await bar.getByRole("button", { name: "Move the header" }).waitFor(T);
    if (await hb("Show listen window").count()) throw new Error("chevron shown before a session");
  });
  await step("plan hover: balance tooltip and the Plan window", async () => {
    await hb("Upgrade to Pro").hover();
    await portal("desktop").getByText("You have 1,240 Credits.").waitFor(T);
    await bar.getByText("Plan window shown.").waitFor(T);
  });
  await shoot("control-bar", "-plan-hover");
  await step("free plan opens pricing", async () => {
    await hb("Upgrade to Pro").click();
    await expectToast("desktop", "Opens app-whisper.com/pricing");
  });
  await page.mouse.move(5, 500);
  await clearToasts();

  await step("plan picker shows every label", async () => {
    for (const [radioName, label] of [
      ["None", "Your plan"],
      ["Pro", "Pro plan"],
      ["Pro Plus", "Pro Plus plan"],
      ["Ultra", "Ultra plan"],
      ["Free", "Upgrade to Pro"],
    ]) {
      await barRadio("Plan", radioName).click();
      await hb(label).waitFor(T);
    }
  });
  await step("no balance: the other tooltip", async () => {
    await barRadio("Credits", "Not available").click();
    await hb("Upgrade to Pro").hover();
    await portal("desktop").getByText("Your Credits balance is not available.").waitFor(T);
    await page.mouse.move(5, 500);
    await barRadio("Credits", "1,240").click();
  });

  await step("Listen ripples while main answers", async () => {
    await hb("Listen").click();
    await header.locator('[data-slot="listen-ripple"]').waitFor(T);
    await expectDisabled(listen, true);
  });
  await shoot("control-bar", "-toggling");
  await step("in session: icon-only Stop with bars, listen window shown", async () => {
    await hb("Stop").waitFor(T);
    await hb("Hide listen window").waitFor(T);
    if ((await listen.textContent()).trim() !== "") throw new Error("Stop is not icon-only");
  });
  await step("chevron toggles the listen window", async () => {
    await hb("Hide listen window").click();
    await hb("Show listen window").waitFor(T);
    if ((await hb("Show listen window").getAttribute("title")) !== "Show listen window") throw new Error("no title");
  });
  await shoot("control-bar", "-in-session");
  await step("Stop pauses: Resume plus Done", async () => {
    await hb("Stop").click();
    await hb("Resume").waitFor(T);
    await hb("Done").waitFor(T);
    await hb("Show listen window").waitFor(T);
  });
  await shoot("control-bar", "-paused");
  await step("Resume goes back in session", async () => {
    await hb("Resume").click();
    await hb("Stop").waitFor(T);
  });
  await step("Done finishes: back to Listen", async () => {
    await hb("Stop").click();
    await hb("Done").click();
    await hb("Listen").waitFor(T);
    if (await hb("Show listen window").count()) throw new Error("chevron left after Done");
  });
  await step("afterSession: Done with the stop square, no ring", async () => {
    await barRadio("Listen", "After").click();
    await hb("Done").waitFor(T);
    if ((await listen.getAttribute("data-status")) !== "afterSession") throw new Error("not afterSession");
    if (await listen.locator("span[style*='mask']").count()) throw new Error("ring shown after the session");
  });
  await shoot("control-bar", "-after-session");
  await step("Show / Hide, Ask, Settings hover, Move", async () => {
    await header.getByRole("button", { name: "Show / Hide" }).click();
    await expectToast("desktop", "Whisper would hide its windows");
    await header.getByRole("button", { name: "Ask" }).click();
    await expectToast("desktop", "Ask would open");
    await hb("Settings").hover();
    await bar.getByText("Settings window shown.").waitFor(T);
    await bar.getByRole("button", { name: "Move the header" }).click();
    await expectToast("desktop", "Dragging moves the header");
  });
  await page.mouse.move(5, 500);
  await barRadio("Listen", "Before").click();
  await settle();
  await shoot("control-bar");
}
