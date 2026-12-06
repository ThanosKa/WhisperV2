import { beforeEach, describe, expect, test } from "vitest";
import { desktopCapturer, shell, systemPreferences } from "electron";
import { createPermissionService } from "@/main/permissions/permission-service";
import { registerPermissionsIpc } from "@/main/permissions/permissions-ipc";
import { electronMock } from "@/tests/setup/electron-mocks";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";

beforeEach(() => {
  registerPermissionsIpc({
    permissionService: createPermissionService({
      systemPreferences,
      shell,
      desktopCapturer,
      platform: "darwin",
    }),
  });
});

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

describe("registerPermissionsIpc", () => {
  test("registers the three permission channels", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "permissions:check",
      "permissions:open-system-preferences",
      "permissions:request-microphone",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("rejects a settings section that is not a string", async () => {
    await expect(
      invoke("permissions:open-system-preferences", { pane: 7 }),
    ).rejects.toThrow(/permissions:open-system-preferences/);
    expect(electronMock.shell.openExternal).not.toHaveBeenCalled();
  });

  describe("on macOS", () => {
    test("a missing screen permission asks for the setup", async () => {
      electronMock.systemPreferences.getMediaAccessStatus.mockImplementation(
        (mediaType: string) => (mediaType === "screen" ? "denied" : "granted"),
      );

      await expect(invoke("permissions:check")).resolves.toEqual({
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

      await expect(invoke("permissions:request-microphone")).resolves.toEqual({
        success: false,
        status: "denied",
      });
    });

    test("the screen recording section opens its privacy pane", async () => {
      await expect(
        invoke("permissions:open-system-preferences", {
          pane: "screen-recording",
        }),
      ).resolves.toEqual({ success: true });

      expect(electronMock.shell.openExternal).toHaveBeenCalledWith(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
      );
    });
  });
});
