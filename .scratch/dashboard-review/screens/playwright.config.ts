import path from "node:path";
import { defineConfig } from "@playwright/test";

const port = Number(process.env["SCREENS_PORT"]);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error("Run through run.sh, which picks SCREENS_PORT");
}

// Recorded viewport. Every baseline is 1100x760 CSS pixels at scale 1.
export const VIEWPORT = { width: 1100, height: 760 };

export default defineConfig({
  testDir: ".",
  testMatch: "dashboard.spec.ts",
  outputDir: "./test-results",
  timeout: 45_000,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  forbidOnly: true,
  reporter: [["list"]],
  expect: {
    toHaveScreenshot: {
      maxDiffPixels: 0,
      threshold: 0.01,
      animations: "disabled",
      caret: "hide",
      scale: "css",
    },
  },
  use: {
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "UTC",
    reducedMotion: "reduce",
    javaScriptEnabled: true,
    browserName: "chromium",
  },
  // The dashboard follows the system setting, so every screen is shot in light and in dark.
  projects: [
    {
      name: "light",
      use: { colorScheme: "light" },
      snapshotPathTemplate: "{testDir}/baselines/{arg}{ext}",
    },
    {
      name: "dark",
      use: { colorScheme: "dark" },
      snapshotPathTemplate: "{testDir}/baselines-dark/{arg}{ext}",
    },
  ],
  webServer: {
    command: "node .build/server.mjs",
    cwd: path.resolve(__dirname),
    url: `http://127.0.0.1:${port}/__ping`,
    reuseExistingServer: false,
    timeout: 20_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
