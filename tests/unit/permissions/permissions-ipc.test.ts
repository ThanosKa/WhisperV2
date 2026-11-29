import { beforeEach, describe, expect, test } from "vitest";
import { desktopCapturer, shell, systemPreferences } from "electron";
import { createPermissionService } from "../../../src/main/permissions/permission-service";
import { registerPermissionsIpc } from "../../../src/main/permissions/permissions-ipc";
import { electronMock } from "../../setup/electron-mocks";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "../../support/from-renderer";

// The permission channels, on the real permission service; only macOS's privacy settings
// (`systemPreferences`) are Electron's stand-in.

beforeEach(() => {
  registerPermissionsIpc({
    permissionService: createPermissionService({
      systemPreferences,
      shell,
      desktopCapturer,
      platform: process.platform,
    }),
  });
});

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

describe("registerPermissionsIpc", () => {
  test("registers the three permission channels", () => {
    expect(channelsRegisteredWith("handle").sort()).toEqual([
      "check-system-permissions",
      "open-system-preferences",
      "request-microphone-permission",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("rejects a settings section that is not a string", async () => {
    await expect(invoke("open-system-preferences", 7)).rejects.toThrow(
      /open-system-preferences/,
    );
    expect(electronMock.shell.openExternal).not.toHaveBeenCalled();
  });

  describe.runIf(process.platform === "darwin")("on macOS", () => {
    test("a missing screen permission asks for the setup", async () => {
      electronMock.systemPreferences.getMediaAccessStatus.mockImplementation(
        (mediaType: string) => (mediaType === "screen" ? "denied" : "granted"),
      );

      await expect(invoke("check-system-permissions")).resolves.toEqual({
        microphone: "granted",
        screen: "denied",
        needsSetup: true,
      });
    });

    test("a microphone the user refuses answers denied", async () => {
      electronMock.systemPreferences.getMediaAccessStatus.mockReturnValue(
        "not-determined",
      );
      electronMock.systemPreferences.askForMediaAccess.mockResolvedValue(false);

      await expect(invoke("request-microphone-permission")).resolves.toEqual({
        success: false,
        status: "denied",
      });
    });

    test("the screen recording section opens its privacy pane", async () => {
      await expect(
        invoke("open-system-preferences", "screen-recording"),
      ).resolves.toEqual({ success: true });

      expect(electronMock.shell.openExternal).toHaveBeenCalledWith(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
      );
    });
  });
});
