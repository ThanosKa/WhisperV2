import type { DesktopCapturer, Shell, SystemPreferences } from "electron";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { PermissionResult, SystemPermissions } from "@/shared/ipc-types";

const log = logger.child({ module: "Permissions" });

const SCREEN_RECORDING_SETTINGS =
  "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";

export type PermissionService = {
  check: () => Promise<SystemPermissions>;
  requestMicrophone: () => Promise<PermissionResult>;
  openScreenRecordingSettings: () => Promise<PermissionResult>;
};

type MacApis = {
  systemPreferences: Pick<
    SystemPreferences,
    "getMediaAccessStatus" | "askForMediaAccess"
  >;
  shell: Pick<Shell, "openExternal">;
  desktopCapturer: Pick<DesktopCapturer, "getSources">;
};

export type PermissionServiceDependencies = MacApis & {
  platform: NodeJS.Platform;
};

const WITHOUT_PROMPTS: PermissionService = {
  check: async () => ({
    microphone: "granted",
    screen: "granted",
    needsSetup: false,
  }),
  requestMicrophone: async () => ({ success: true }),
  openScreenRecordingSettings: async () => ({
    success: false,
    error: "Not supported on this platform",
  }),
};

export function createPermissionService({
  platform,
  ...apis
}: PermissionServiceDependencies): PermissionService {
  return platform === "darwin" ? macPermissions(apis) : WITHOUT_PROMPTS;
}

function macPermissions({
  systemPreferences,
  shell,
  desktopCapturer,
}: MacApis): PermissionService {
  const listAppUnderScreenRecording = async () => {
    try {
      await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: { width: 1, height: 1 },
      });
    } catch (err) {
      log.info(
        { error: errorMessage(err) },
        "Screen capture refused before the grant, as expected",
      );
    }
  };

  return {
    async check() {
      try {
        const microphone = systemPreferences.getMediaAccessStatus("microphone");
        const screen = systemPreferences.getMediaAccessStatus("screen");
        const permissions = {
          microphone,
          screen,
          needsSetup: microphone !== "granted" || screen !== "granted",
        };
        log.info({ permissions }, "System permissions status");
        return permissions;
      } catch (err) {
        log.error({ err }, "Could not read the system permissions");
        return {
          microphone: "unknown",
          screen: "unknown",
          needsSetup: true,
          error: errorMessage(err),
        };
      }
    },

    async requestMicrophone() {
      try {
        if (systemPreferences.getMediaAccessStatus("microphone") === "granted")
          return { success: true, status: "granted" };
        const allowed = await systemPreferences.askForMediaAccess("microphone");
        log.info({ allowed }, "Microphone prompt answered");
        return allowed
          ? { success: true, status: "granted" }
          : { success: false, status: "denied" };
      } catch (err) {
        log.error({ err }, "Microphone prompt failed");
        return { success: false, error: errorMessage(err) };
      }
    },

    async openScreenRecordingSettings() {
      await listAppUnderScreenRecording();
      try {
        await shell.openExternal(SCREEN_RECORDING_SETTINGS);
        return { success: true };
      } catch (err) {
        log.error({ err }, "Could not open the Screen Recording settings");
        return { success: false, error: errorMessage(err) };
      }
    },
  };
}
