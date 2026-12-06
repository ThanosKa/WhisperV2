import { EventEmitter } from "node:events";
import { describe, expect, test } from "vitest";
import type { UpdateInfo } from "electron-updater";
import { startAutoUpdate, type Updater } from "@/main/updates/auto-update";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

function createFakeUpdater() {
  const emitter = new EventEmitter();
  const calls: string[] = [];
  const updater = Object.assign(emitter, {
    checkForUpdatesAndNotify: () => {
      calls.push("check");
      return Promise.resolve(null);
    },
    downloadUpdate: () => {
      calls.push("download");
      return Promise.resolve([]);
    },
    quitAndInstall: () => {
      calls.push("install");
    },
  }) satisfies Updater;
  return { updater, calls };
}

const info = {
  version: "2.4.0",
  releaseDate: "2026-11-20T10:00:00.000Z",
  releaseName: "Spring cleaning",
  files: [],
  // oxlint-disable-next-line typescript/no-deprecated -- electron-updater's UpdateInfo still requires `path` and `sha512`
  path: "",
  // oxlint-disable-next-line typescript/no-deprecated -- electron-updater's UpdateInfo still requires `path` and `sha512`
  sha512: "",
} satisfies UpdateInfo;

function setup({ isDevelopment = false } = {}) {
  const { updater, calls } = createFakeUpdater();
  const windows = createWindowsRecorder({ open: ["header"] });
  startAutoUpdate({
    updater,
    windows,
    currentVersion: "2.3.0",
    releaseUrl: "https://example.test/releases",
    isDevelopment,
  });
  return { updater, calls, windows };
}

describe("autoUpdate", () => {
  test("checks for an update once on start", () => {
    expect(setup().calls).toEqual(["check"]);
  });

  test("the downloaded notice carries the version, date and name of the downloaded update", () => {
    const { updater, windows } = setup();

    updater.emit("update-downloaded", info);

    expect(
      windows.argsSentTo({
        window: "header",
        channel: "app:update-downloaded",
      }),
    ).toEqual([
      [
        {
          version: "2.4.0",
          releaseDate: "2026-11-20T10:00:00.000Z",
          releaseName: "Spring cleaning",
        },
      ],
    ]);
  });

  test("an available update is announced once, with the release link, and downloaded", () => {
    const { updater, calls, windows } = setup();

    updater.emit("update-available", info);

    expect(
      windows.argsSentTo({ window: "header", channel: "app:update-available" }),
    ).toEqual([
      [
        {
          version: "2.4.0",
          releaseDate: "2026-11-20T10:00:00.000Z",
          releaseName: "Spring cleaning",
          releaseUrl: "https://example.test/releases",
        },
      ],
    ]);
    expect(calls).toEqual(["check", "download"]);
  });

  test("in development an available update is announced but not downloaded", () => {
    const { updater, calls, windows } = setup({ isDevelopment: true });

    updater.emit("update-available", info);

    expect(
      windows.argsSentTo({ window: "header", channel: "app:update-available" }),
    ).toHaveLength(1);
    expect(calls).toEqual(["check"]);
  });

  test("no update tells the windows the running version", () => {
    const { updater, windows } = setup();

    updater.emit("update-not-available", info);

    expect(
      windows.argsSentTo({
        window: "header",
        channel: "app:update-not-available",
      }),
    ).toEqual([[{ currentVersion: "2.3.0" }]]);
  });

  test("an updater error tells the windows its message, or a default", () => {
    const { updater, windows } = setup();

    updater.emit("error", new Error("network down"));
    updater.emit("error", new Error(""));

    expect(
      windows.argsSentTo({ window: "header", channel: "app:update-error" }),
    ).toEqual([
      [{ error: "network down" }],
      [{ error: "Unknown update error" }],
    ]);
  });
});
