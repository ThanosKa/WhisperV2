import { beforeEach, describe, expect, test } from "vitest";
import { registerSettingsIpc } from "@/main/settings/settings-ipc";
import { electronMock } from "@/tests/setup/electron-mocks";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";

beforeEach(() => {
  registerSettingsIpc();
});

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

describe("registerSettingsIpc", () => {
  test("registers the two Settings channels", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "settings:get-app-version",
      "settings:open-data-folder",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("answers the app's version and opens the database folder", async () => {
    await expect(invoke("settings:get-app-version")).resolves.toBe("1.7.0");

    await expect(invoke("settings:open-data-folder")).resolves.toEqual({
      success: true,
    });
    expect(electronMock.shell.openPath).toHaveBeenCalledWith(
      "/mock/app/path/userData",
    );
  });
});
