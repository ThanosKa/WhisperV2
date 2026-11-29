import type { UpdateInfo } from "electron-updater";
import type { Windows } from "./window/window-manager";
import { errorMessage } from "./logger/errors";
import { logger } from "./logger/logger";

const log = logger.child({ module: "AutoUpdater" });

/** The part of electron-updater's `autoUpdater` this module uses, so a test can stand in for it. */
export type Updater = {
  on(event: "checking-for-update", listener: () => void): unknown;
  on(
    event: "update-available" | "update-not-available" | "update-downloaded",
    listener: (info: UpdateInfo) => void,
  ): unknown;
  on(
    event: "download-progress",
    listener: (progress: { percent: number }) => void,
  ): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  checkForUpdatesAndNotify(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
};

export type AutoUpdateDependencies = {
  updater: Updater;
  windows: Pick<Windows, "broadcast">;
  /** The running app's version, sent when no update is found. */
  currentVersion: string;
  /** Where the update notice sends people to read about the release. */
  releaseUrl: string;
  /** In development the update is not downloaded by hand. */
  isDevelopment: boolean;
};

/**
 * Checks for an update once and tells every window what happens: found, none, failed, downloaded.
 * The version, date and name sent with each notice come from the one info object electron-updater passes.
 */
export function startAutoUpdate({
  updater,
  windows,
  currentVersion,
  releaseUrl,
  isDevelopment,
}: AutoUpdateDependencies): void {
  updater.on("checking-for-update", () => {
    log.info("Checking for update");
  });

  updater.on("update-available", (info) => {
    log.info({ info }, "Update available");
    windows.broadcast({
      channel: "app:update-available",
      args: [
        {
          version: info.version,
          releaseDate: info.releaseDate,
          releaseName: info.releaseName,
          releaseUrl,
        },
      ],
    });
    if (isDevelopment) return;
    updater.downloadUpdate().catch((error: unknown) => {
      log.error({ err: error }, "Update download failed");
    });
  });

  updater.on("update-not-available", (info) => {
    log.info({ info }, "Update not available");
    windows.broadcast({
      channel: "app:update-not-available",
      args: [{ currentVersion }],
    });
  });

  updater.on("error", (error) => {
    log.error({ err: error }, "Auto-updater error");
    windows.broadcast({
      channel: "app:update-error",
      args: [{ error: error.message || "Unknown update error" }],
    });
  });

  updater.on("download-progress", (progress) => {
    log.info({ percent: progress.percent }, "Download progress");
  });

  updater.on("update-downloaded", (info) => {
    log.info({ info }, "Update downloaded");
    // The window shows the notice; it does not install by itself.
    windows.broadcast({
      channel: "app:update-downloaded",
      args: [
        {
          version: info.version,
          releaseDate: info.releaseDate,
          releaseName: info.releaseName,
        },
      ],
    });
  });

  updater.checkForUpdatesAndNotify().catch((error: unknown) => {
    log.error({ error: errorMessage(error) }, "Error checking for updates");
  });
}
