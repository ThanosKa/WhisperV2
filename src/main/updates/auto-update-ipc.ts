import type { Updater } from "./auto-update";
import type { Windows } from "@/main/window/window-manager";
import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";

const log = logger.child({ module: "AutoUpdateIpc" });

const updatesDisabledInDevelopment = {
  success: false,
  error: "Development mode - updates disabled",
} as const;

type AutoUpdateIpcDependencies = {
  updater: Pick<Updater, "checkForUpdatesAndNotify" | "quitAndInstall">;
  windows: Pick<Windows, "destroyAll">;
  isDevelopment: boolean;
};

export function registerAutoUpdateIpc({
  updater,
  windows,
  isDevelopment,
}: AutoUpdateIpcDependencies) {
  return registerHandlers({
    "settings:check-for-updates": async () => {
      if (isDevelopment) return updatesDisabledInDevelopment;
      try {
        await updater.checkForUpdatesAndNotify();
        return { success: true };
      } catch (error) {
        log.error({ err: error }, "Error checking for updates");
        return { success: false, error: errorMessage(error) };
      }
    },
    "settings:install-update": async () => {
      if (isDevelopment) return updatesDisabledInDevelopment;
      try {
        log.info("Force closing all windows before update install");
        windows.destroyAll();

        await new Promise((resolve) => setTimeout(resolve, 100));

        log.info("Calling quitAndInstall");
        updater.quitAndInstall(false, true);
        return { success: true };
      } catch (error) {
        log.error({ err: error }, "Error installing update");
        return { success: false, error: errorMessage(error) };
      }
    },
  } satisfies Partial<IpcHandlers>);
}
