import { describe, expect, test } from "vitest";
import type { Updater } from "../../../src/main/auto-update";
import { registerAutoUpdateIpc } from "../../../src/main/auto-update-ipc";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "../../support/from-renderer";
import { createWindowsRecorder } from "../../support/windows-recorder";

// The Settings window's update buttons, on a fake updater that records each call, and the windows recorded.

function setup({ isDevelopment = false, failCheck = false } = {}) {
  const calls: string[] = [];
  const updater = {
    checkForUpdatesAndNotify: () => {
      calls.push("check");
      return failCheck
        ? Promise.reject(new Error("feed unreachable"))
        : Promise.resolve(null);
    },
    quitAndInstall: (isSilent?: boolean, isForceRunAfter?: boolean) => {
      calls.push(
        `install silent=${String(isSilent)} runAfter=${String(isForceRunAfter)}`,
      );
    },
  } satisfies Pick<Updater, "checkForUpdatesAndNotify" | "quitAndInstall">;
  const windows = createWindowsRecorder({ open: ["header", "settings"] });
  registerAutoUpdateIpc({ updater, windows, isDevelopment });
  return { calls, windows };
}

const invoke = (channel: string) => fromRenderer({ method: "handle", channel });

describe("registerAutoUpdateIpc", () => {
  test("registers the two update channels", () => {
    setup();

    expect(channelsRegisteredWith("handle").sort()).toEqual([
      "app:check-for-updates",
      "app:install-update",
    ]);
  });

  test("checking asks the updater", async () => {
    const { calls } = setup();

    await expect(invoke("app:check-for-updates")).resolves.toEqual({
      success: true,
    });
    expect(calls).toEqual(["check"]);
  });

  test("a failed check answers its error", async () => {
    setup({ failCheck: true });

    await expect(invoke("app:check-for-updates")).resolves.toEqual({
      success: false,
      error: "feed unreachable",
    });
  });

  test("installing closes every window first, then quits into the update and runs it", async () => {
    const { calls, windows } = setup();

    await expect(invoke("app:install-update")).resolves.toEqual({
      success: true,
    });

    expect(windows.requests).toEqual([{ method: "destroyAll" }]);
    expect(calls).toEqual(["install silent=false runAfter=true"]);
  });

  test("in development, neither checks nor installs", async () => {
    const { calls, windows } = setup({ isDevelopment: true });

    await expect(invoke("app:check-for-updates")).resolves.toEqual({
      success: false,
      error: "Development mode - updates disabled",
    });
    await expect(invoke("app:install-update")).resolves.toEqual({
      success: false,
      error: "Development mode - updates disabled",
    });
    expect(calls).toEqual([]);
    expect(windows.requests).toEqual([]);
  });
});
