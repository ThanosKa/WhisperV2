import type { Page } from "@playwright/test";
import type { BrowserWindow } from "electron";
import { queryDatabase } from "./database";
import { FAKE_TRANSCRIPT, type FakeServer } from "./fake-server";

const MIC_CHUNK_BYTES = 3200;
import { expect, findWindow, test, type RunningApp } from "./fixtures";
import {
  askAQuestion,
  headerButton,
  listenUntilTranscript,
  QUESTION,
} from "./flows";

async function finishListening({
  electronApp,
  headerWindow,
  listenWindow,
  fakeServer,
}: RunningApp & {
  listenWindow: Page;
  fakeServer: FakeServer;
}) {
  await headerButton({ headerWindow, name: "Stop" }).click();
  await expect(headerButton({ headerWindow, name: "Resume" })).toBeVisible();
  await headerButton({ headerWindow, name: "Done" }).click();
  await expect(headerButton({ headerWindow, name: "Resume" })).toHaveCount(0);
  await expect(headerButton({ headerWindow, name: "Stop" })).toHaveCount(0);
  const listenBrowserWindow = await electronApp.browserWindow(listenWindow);
  await expect
    .poll(() =>
      listenBrowserWindow.evaluate((win: BrowserWindow) => win.isVisible()),
    )
    .toBe(false);
  await expect
    .poll(() => fakeServer.agentRequests.some(({ kind }) => kind === "summary"))
    .toBe(true);
}

test("the app opens on the main header", async ({ headerWindow }) => {
  await expect(headerButton({ headerWindow, name: "Listen" })).toBeVisible();
  await expect(
    headerWindow.getByRole("button", { name: "Open browser to login" }),
  ).toHaveCount(0);
  await expect(
    headerWindow.getByRole("heading", { name: "Permissions" }),
  ).toHaveCount(0);
});

test("Ask streams the answer to a typed question", async ({
  electronApp,
  headerWindow,
  fakeServer,
}) => {
  await askAQuestion({ electronApp, headerWindow });

  expect(fakeServer.agentRequests.map(({ kind }) => kind)).toEqual(["ask"]);
  expect(JSON.stringify(fakeServer.agentRequests[0]?.body)).toContain(QUESTION);
});

test("Listen shows the transcript and saves the session", async ({
  electronApp,
  headerWindow,
  fakeServer,
  userDataDir,
}) => {
  const listenWindow = await listenUntilTranscript({
    electronApp,
    headerWindow,
  });
  expect(fakeServer.micChunks.length).toBeGreaterThan(0);
  expect(
    fakeServer.micChunks.filter(({ bytes }) => bytes !== MIC_CHUNK_BYTES),
    "microphone chunks that are not 100 ms of 16 kHz 16-bit PCM",
  ).toEqual([]);
  await finishListening({
    electronApp,
    headerWindow,
    listenWindow,
    fakeServer,
  });
  await electronApp.close();

  const sessions = await queryDatabase({
    userDataDir,
    sql: "SELECT session_type, ended_at IS NOT NULL AS ended FROM sessions WHERE session_type = 'listen'",
  });
  expect(sessions).toEqual([{ session_type: "listen", ended: 1 }]);
  const transcripts = await queryDatabase({
    userDataDir,
    sql: "SELECT speaker, text FROM transcripts",
  });
  expect(transcripts).toEqual([{ speaker: "Me", text: FAKE_TRANSCRIPT }]);
});

test("the analysis preset chosen in Listen is still chosen after a restart", async ({
  launchApp,
  fakeServer,
}) => {
  const firstRun = await launchApp();
  const firstHeader = await findWindow({
    electronApp: firstRun,
    view: "header",
  });
  const firstListen = await listenUntilTranscript({
    electronApp: firstRun,
    headerWindow: firstHeader,
  });
  const firstPreset = firstListen.getByRole("combobox", {
    name: "Analysis preset",
  });
  await expect(firstPreset).toHaveText("Meetings");
  await firstPreset.click();
  await firstListen.getByRole("option", { name: "Recruiting" }).click();
  await expect(firstPreset).toHaveText("Recruiting");
  await finishListening({
    electronApp: firstRun,
    headerWindow: firstHeader,
    listenWindow: firstListen,
    fakeServer,
  });
  await firstRun.close();

  const secondRun = await launchApp();
  const secondHeader = await findWindow({
    electronApp: secondRun,
    view: "header",
  });
  const secondPreset = (
    await listenUntilTranscript({
      electronApp: secondRun,
      headerWindow: secondHeader,
    })
  ).getByRole("combobox", { name: "Analysis preset" });
  await expect(secondPreset).toHaveText("Recruiting");
});
