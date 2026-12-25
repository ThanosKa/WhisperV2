import { describe, expect, test } from "vitest";
import { desktopCapturer, shell, systemPreferences } from "electron";
import { createPermissionService } from "@/main/permissions/permission-service";
import { registerPermissionsIpc } from "@/main/permissions/permissions-ipc";
import { electronMock } from "@/tests/setup/electron-mocks";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";

const SCREEN_RECORDING_PANE =
  "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";
const MICROPHONE_PANE =
  "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone";

const register = ({ platform }: { platform: NodeJS.Platform }) =>
  registerPermissionsIpc({
    permissionService: createPermissionService({
      systemPreferences,
      shell,
      desktopCapturer,
      platform,
    }),
  });

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

const openScreenRecording = () =>
  invoke("permissions:open-system-preferences", { pane: "screen-recording" });
const openMicrophone = () =>
  invoke("permissions:open-system-preferences", { pane: "microphone" });

describe("registerPermissionsIpc", () => {
  test("registers the three permission channels", () => {
    register({ platform: "darwin" });

    expect(channelsRegisteredWith("handle")).toEqual([
      "permissions:check",
      "permissions:open-system-preferences",
      "permissions:request-microphone",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("rejects a settings section that is not a string", async () => {
    register({ platform: "darwin" });

    await expect(
      invoke("permissions:open-system-preferences", { pane: 7 }),
    ).rejects.toThrow(/permissions:open-system-preferences/);
    expect(electronMock.shell.openExternal).not.toHaveBeenCalled();
  });

  test("rejects a settings section other than screen recording or microphone", async () => {
    register({ platform: "darwin" });

    await expect(
      invoke("permissions:open-system-preferences", { pane: "camera" }),
    ).rejects.toThrow(/permissions:open-system-preferences/);
    expect(electronMock.shell.openExternal).not.toHaveBeenCalled();
  });

  describe("on macOS", () => {
    const onMac = () => register({ platform: "darwin" });

    test("both permissions granted needs no setup", async () => {
      onMac();

      await expect(invoke("permissions:check")).resolves.toEqual({
        microphone: "granted",
        screen: "granted",
        needsSetup: false,
      });
    });

    test("a missing screen permission asks for the setup", async () => {
      onMac();
      electronMock.systemPreferences.getMediaAccessStatus.mockImplementation(
        (mediaType: string) => (mediaType === "screen" ? "denied" : "granted"),
      );

      await expect(invoke("permissions:check")).resolves.toEqual({
        microphone: "granted",
        screen: "denied",
        needsSetup: true,
      });
    });

    test("a status that cannot be read answers unknown and asks for the setup", async () => {
      onMac();
      electronMock.systemPreferences.getMediaAccessStatus.mockImplementation(
        () => {
          throw new Error("no access");
        },
      );

      await expect(invoke("permissions:check")).resolves.toEqual({
        microphone: "unknown",
        screen: "unknown",
        needsSetup: true,
        error: "no access",
      });
    });

    test("a microphone already granted answers granted without asking again", async () => {
      onMac();

      await expect(invoke("permissions:request-microphone")).resolves.toEqual({
        success: true,
        status: "granted",
      });
      expect(
        electronMock.systemPreferences.askForMediaAccess,
      ).not.toHaveBeenCalled();
    });

    test("a microphone the user allows answers granted", async () => {
      onMac();
      electronMock.systemPreferences.getMediaAccessStatus.mockReturnValue(
        "not-determined",
      );

      await expect(invoke("permissions:request-microphone")).resolves.toEqual({
        success: true,
        status: "granted",
      });
      expect(
        electronMock.systemPreferences.askForMediaAccess,
      ).toHaveBeenCalledWith("microphone");
    });

    test("a microphone the user refuses answers denied", async () => {
      onMac();
      electronMock.systemPreferences.getMediaAccessStatus.mockReturnValue(
        "not-determined",
      );
      electronMock.systemPreferences.askForMediaAccess.mockResolvedValue(false);

      await expect(invoke("permissions:request-microphone")).resolves.toEqual({
        success: false,
        status: "denied",
      });
    });

    test("a microphone prompt that fails answers its error", async () => {
      onMac();
      electronMock.systemPreferences.getMediaAccessStatus.mockReturnValue(
        "not-determined",
      );
      electronMock.systemPreferences.askForMediaAccess.mockRejectedValue(
        new Error("prompt failed"),
      );

      await expect(invoke("permissions:request-microphone")).resolves.toEqual({
        success: false,
        error: "prompt failed",
      });
    });

    test("the screen recording section asks to capture the screen once, then opens its privacy pane", async () => {
      onMac();

      await expect(openScreenRecording()).resolves.toEqual({ success: true });

      expect(electronMock.desktopCapturer.getSources).toHaveBeenCalledWith(
        expect.objectContaining({ types: ["screen"] }),
      );
      expect(electronMock.shell.openExternal).toHaveBeenCalledWith(
        SCREEN_RECORDING_PANE,
      );
    });

    test("the microphone section opens its privacy pane without asking to capture the screen", async () => {
      onMac();

      await expect(openMicrophone()).resolves.toEqual({ success: true });

      expect(electronMock.desktopCapturer.getSources).not.toHaveBeenCalled();
      expect(electronMock.shell.openExternal).toHaveBeenCalledWith(
        MICROPHONE_PANE,
      );
    });

    test("a screen capture the system refuses still opens the privacy pane", async () => {
      onMac();
      electronMock.desktopCapturer.getSources.mockRejectedValue(
        new Error("not allowed"),
      );

      await expect(openScreenRecording()).resolves.toEqual({ success: true });
      expect(electronMock.shell.openExternal).toHaveBeenCalledWith(
        SCREEN_RECORDING_PANE,
      );
    });

    test("a privacy pane that does not open answers its error", async () => {
      onMac();
      electronMock.shell.openExternal.mockRejectedValue(
        new Error("no handler"),
      );

      await expect(openScreenRecording()).resolves.toEqual({
        success: false,
        error: "no handler",
      });
    });
  });

  describe.each(["win32", "linux"] as const)("on %s", (platform) => {
    test("both permissions read as granted and need no setup", async () => {
      register({ platform });

      await expect(invoke("permissions:check")).resolves.toEqual({
        microphone: "granted",
        screen: "granted",
        needsSetup: false,
      });
      expect(
        electronMock.systemPreferences.getMediaAccessStatus,
      ).not.toHaveBeenCalled();
    });

    test("the microphone request succeeds without a prompt", async () => {
      register({ platform });

      await expect(invoke("permissions:request-microphone")).resolves.toEqual({
        success: true,
      });
      expect(
        electronMock.systemPreferences.askForMediaAccess,
      ).not.toHaveBeenCalled();
    });

    test.each([
      ["screen recording", openScreenRecording],
      ["microphone", openMicrophone],
    ])("the %s section is not supported", async (_section, open) => {
      register({ platform });

      await expect(open()).resolves.toEqual({
        success: false,
        error: "Not supported on this platform",
      });
      expect(electronMock.desktopCapturer.getSources).not.toHaveBeenCalled();
      expect(electronMock.shell.openExternal).not.toHaveBeenCalled();
    });
  });
});
