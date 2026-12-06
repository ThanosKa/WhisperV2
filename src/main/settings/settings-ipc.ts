import { app, shell } from "electron";
import { handle } from "@/main/ipc/typed-ipc";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";

const log = logger.child({ module: "SettingsIpc" });

export function registerSettingsIpc() {
  handle({
    channel: "settings:get-app-version",
    handler: () => app.getVersion(),
  });
  handle({
    channel: "settings:open-data-folder",
    handler: async () => {
      try {
        const userDataPath = app.getPath("userData");
        await shell.openPath(userDataPath);
        log.info({ userDataPath }, "Opened DB folder");
        return { success: true };
      } catch (error) {
        log.error({ err: error }, "Failed to open DB folder");
        return { success: false, error: errorMessage(error) };
      }
    },
  });
}
