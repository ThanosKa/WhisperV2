import type { Page } from "@playwright/test";
import type { BrowserWindow, Rectangle } from "electron";
import { FAKE_ANSWER } from "./fake-server";
import { expect, test } from "./fixtures";
import { askAQuestion, listenUntilTranscript, QUESTION } from "./flows";

const MORE_QUESTIONS = 7;
const MOVE = "window-move";
const checkEverySpot = expect.configure({ soft: true });
const HEADER_SPOTS = [0, 0.25, 0.45, 0.55, 0.65, 0.8, 1, 0];

const cutOff = ({ page }: { page: Page }) =>
  page.evaluate(() => {
    const panel = document.querySelector("[data-glass]");
    if (panel === null) throw new Error("The window shows no panel");
    return Math.max(
      0,
      panel.getBoundingClientRect().bottom - window.innerHeight,
    );
  });

test("Ask and Listen stay on the screen, whole and clear of the header, wherever the header goes", async ({
  electronApp,
  headerWindow,
}) => {
  const askWindow = await askAQuestion({ electronApp, headerWindow });
  const input = askWindow.getByRole("textbox", { name: "Ask anything" });
  for (let asked = 1; asked <= MORE_QUESTIONS; asked += 1) {
    await input.fill(QUESTION);
    await input.press("Enter");
    await expect(askWindow.getByText(FAKE_ANSWER, { exact: true })).toHaveCount(
      asked + 1,
    );
  }
  const listenWindow = await listenUntilTranscript({
    electronApp,
    headerWindow,
  });

  const area = await electronApp.evaluate(
    ({ screen }) => screen.getPrimaryDisplay().workArea,
  );
  const header = await electronApp.browserWindow(headerWindow);
  const windows = {
    ask: await electronApp.browserWindow(askWindow),
    listen: await electronApp.browserWindow(listenWindow),
  };
  const boundsOf = (panel: keyof typeof windows): Promise<Rectangle> =>
    windows[panel].evaluate((win: BrowserWindow) => win.getBounds());

  const moves: string[] = [];
  electronApp.process().stdout?.on("data", (chunk: Buffer) => {
    moves.push(
      ...chunk
        .toString()
        .split("\n")
        .filter((line) => line.startsWith(MOVE)),
    );
  });
  for (const [name, win] of Object.entries({ header, ...windows }))
    await win.evaluate((win: BrowserWindow, label) => {
      let last = "";
      const note = (how: string) => {
        const { x, y, width, height } = win.getBounds();
        const now = `x=${x} y=${y} ${width}x${height}`;
        if (now === last) return;
        last = now;
        process.stdout.write(`\n${label} ${Date.now()} ${how} ${now}\n`);
      };
      win.on("moved", () => note("moved"));
      win.on("resize", () => note("resize"));
      const watch = setInterval(() => note("unannounced"), 5);
      win.once("closed", () => clearInterval(watch));
    }, `${MOVE} ${name}`);

  const problems = async () => {
    const bar: Rectangle = await header.evaluate((win: BrowserWindow) =>
      win.getBounds(),
    );
    const found: string[] = [];
    for (const panel of ["ask", "listen"] as const) {
      const { y, height } = await boundsOf(panel);
      if (y < area.y || y + height > area.y + area.height)
        found.push(`${panel} is off the screen`);
      if (y < bar.y + bar.height && y + height > bar.y)
        found.push(
          `${panel} covers the header (${panel} y=${y} height=${height}, header y=${bar.y} height=${bar.height})`,
        );
    }
    const [ask, listen] = [await boundsOf("ask"), await boundsOf("listen")];
    if (listen.x + listen.width > ask.x) found.push("listen covers ask");
    if ((await cutOff({ page: askWindow })) > 0) found.push("ask is cut off");
    if ((await cutOff({ page: listenWindow })) > 0)
      found.push("listen is cut off");
    return found;
  };

  const heights: number[] = [];
  for (const spot of HEADER_SPOTS) {
    await header.evaluate(
      (win: BrowserWindow, { y, height, spot }) => {
        const bar = win.getBounds();
        win.setPosition(bar.x, Math.round(y + (height - bar.height) * spot));
      },
      { ...area, spot },
    );
    moves.push(`${MOVE} ${Date.now()} header goes to ${spot}`);
    await checkEverySpot
      .poll(problems, { message: `header at ${spot}` })
      .toEqual([]);
    await askWindow.waitForTimeout(400);
    const settled = await problems();
    checkEverySpot(
      settled,
      `header at ${spot}, settled\n${moves.slice(-40).join("\n")}`,
    ).toEqual([]);
    heights.push((await boundsOf("ask")).height);
  }

  expect(Math.min(...heights)).toBeLessThan(heights[0] ?? 0);
  expect(heights.at(-1)).toBe(heights[0]);
});
