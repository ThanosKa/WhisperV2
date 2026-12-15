import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { Auth } from "@/main/auth/auth";
import type { Repositories } from "@/main/db/create-repositories";
import type { Presets } from "@/main/presets/presets";
import type { SessionId } from "@/shared/session-id";
import { logger } from "@/main/logger/logger";
import { createCurrentUserData } from "./current-user-data";
import { createDashboardApp } from "./dashboard-app";
import { serveOnFreePort } from "./serve-on-free-port";

const log = logger.child({ module: "Dashboard" });

const staticDir = (): string =>
  app.isPackaged
    ? path.join(process.resourcesPath, "out")
    : path.join(__dirname, "..", "..", "whisper_web", "out");

export async function startDashboard({
  auth,
  repositories,
  settingsService,
  liveSessionId,
}: {
  auth: Pick<Auth, "currentUser">;
  repositories: Repositories;
  settingsService: Pick<Presets, "notifyPresetUpdate">;
  liveSessionId: () => SessionId | null;
}): Promise<string | null> {
  log.info("Starting the dashboard");

  const dir = staticDir();
  if (!fs.existsSync(dir)) {
    log.error(
      { staticDir: dir },
      "Frontend build directory not found. Run 'pnpm run build:web' first.",
    );
    app.quit();
    return null;
  }

  const dashboardApp = createDashboardApp({
    data: createCurrentUserData({
      repositories,
      currentUser: auth.currentUser,
      liveSessionId,
      log,
    }),
    notifyPresetUpdate: settingsService.notifyPresetUpdate,
    log,
    staticDir: dir,
  });
  const server = await serveOnFreePort({ app: dashboardApp });
  app.once("before-quit", () => void server.close());

  return server.url;
}
