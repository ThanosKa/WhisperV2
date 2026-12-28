import { app, shell } from "electron";
import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { AiSettingsStore } from "@/main/agent/ai-settings";
import type { CreditsStore } from "@/main/credits/credits";
import type { ErrorReports } from "@/main/error-reports/error-reports";
import type { Transparency } from "./transparency";

const log = logger.child({ module: "SettingsIpc" });

export function registerSettingsIpc({
  aiSettings,
  credits,
  errorReports,
  transparency,
}: {
  aiSettings: Pick<AiSettingsStore, "get" | "set">;
  credits: Pick<CreditsStore, "get">;
  errorReports: Pick<ErrorReports, "enabled" | "setEnabled">;
  transparency: Transparency;
}) {
  return registerHandlers({
    "settings:get-credits": () => credits.get(),
    "settings:get-ai": async () => await aiSettings.get(),
    "settings:set-ai": async (change) => await aiSettings.set(change),
    "settings:get-app-version": () => app.getVersion(),
    "settings:get-error-reports": () => errorReports.enabled(),
    "settings:set-error-reports": (change) => errorReports.setEnabled(change),
    "settings:get-transparency": () => transparency.get(),
    "settings:set-transparency": (change) => transparency.set(change),
    "settings:open-data-folder": async () => {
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
  } satisfies Partial<IpcHandlers>);
}
