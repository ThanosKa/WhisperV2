import { BackupError, NewerDatabaseError } from "./db/database";
import type { Logger } from "./logger/logger";

type LifecycleLog = Pick<Logger, "info" | "warn" | "error">;

export type StartupDialogs = {
  ask(question: {
    type: "warning";
    title: string;
    message: string;
    detail: string;
    buttons: string[];
    defaultId: number;
    cancelId: number;
  }): Promise<{ response: number }>;
  fail(message: { title: string; content: string }): void;
};

const OPEN_DOWNLOAD_PAGE = 0;

export async function reportStartupFailure({
  err,
  dialogs,
  openReleasePage,
  quit,
  log,
}: {
  err: unknown;
  dialogs: StartupDialogs;
  openReleasePage: () => Promise<void>;
  quit: () => void;
  log: LifecycleLog;
}): Promise<void> {
  if (err instanceof NewerDatabaseError) {
    log.error({ err }, "Database is from a newer build");
    const { response } = await dialogs.ask({
      type: "warning",
      title: "Update Whisper",
      message: "Update Whisper to open your conversations",
      detail:
        "Your conversations were saved by a newer version of Whisper. Install the latest version to open them.",
      buttons: ["Open download page", "Quit"],
      defaultId: OPEN_DOWNLOAD_PAGE,
      cancelId: 1,
    });
    if (response === OPEN_DOWNLOAD_PAGE)
      await openReleasePage().catch((openErr: unknown) =>
        log.warn({ err: openErr }, "Could not open the download page"),
      );
    quit();
    return;
  }

  if (err instanceof BackupError) {
    log.error({ err }, "Database backup before migrating failed");
    dialogs.fail({
      title: "Not enough disk space",
      content:
        "Whisper needs to make a copy of your conversations before it updates them, and the copy could not be saved. Free some disk space, then open Whisper again.",
    });
    quit();
    return;
  }

  log.error(
    { err },
    "Database initialization failed - some features may not work",
  );
  dialogs.fail({
    title: "Application Error",
    content:
      "A critical error occurred during startup. Some features might be disabled. Please restart the application.",
  });
}

export type QuitEvent = { preventDefault(): void };

export function createShutdown({
  stopCapture,
  closeDatabase,
  exit,
  log,
}: {
  stopCapture: () => Promise<void>;
  closeDatabase: () => void;
  exit: () => void;
  log: LifecycleLog;
}) {
  let started = false;

  const closeAll = async () => {
    await stopCapture();
    log.info("Audio capture stopped");
    try {
      closeDatabase();
      log.info("Database connections closed");
    } catch (err) {
      log.warn({ err }, "Error closing database");
    }
  };

  return function onBeforeQuit(event: QuitEvent): Promise<void> {
    if (started) {
      log.info("Shutdown already in progress, allowing quit");
      return Promise.resolve();
    }
    started = true;
    event.preventDefault();
    log.info("App is about to quit. Starting graceful shutdown");
    return closeAll()
      .then(() => log.info("Graceful shutdown completed successfully"))
      .catch((err: unknown) =>
        log.error({ err }, "Error during graceful shutdown"),
      )
      .finally(() => {
        log.info("Exiting application");
        exit();
      });
  };
}
