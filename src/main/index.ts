import "dotenv/config";
import { env } from "./config/env";

import {
  app,
  desktopCapturer,
  dialog,
  globalShortcut,
  nativeImage,
  session,
  shell,
  systemPreferences,
} from "electron";
import Store from "electron-store";
import { autoUpdater } from "electron-updater";
import { startAutoUpdate } from "./updates/auto-update";
import { setupDeepLinks } from "./deep-links";
import { followDisplays, openOverlay, windows } from "./window/window-manager";
import path from "path";
import type Database from "better-sqlite3";
import { BackupError, NewerDatabaseError, openDatabase } from "./db/database";
import { createRepositories } from "./db/create-repositories";
import { createAskService } from "./ask/ask-service";
import { createScreenCapture } from "./ask/screen-capture";
import { createAgentClient } from "./agent/agent-client";
import { createAiSettings } from "./agent/ai-settings";
import { createCredits } from "./credits/credits";
import { createAccountRefresh } from "./credits/account-refresh";
import { createListenAgent } from "./agent/listen-agent";
import { startAuth } from "./auth/auth";
import { createPermissionService } from "./permissions/permission-service";
import { createPresets } from "./presets/presets";
import { createShortcutsService } from "./shortcuts/shortcuts-service";
import { readTuningConfig, USER_CONFIG_FILE } from "./config/config";
import {
  createListenService,
  type ListenService,
} from "./listen/listen-service";
import {
  handleDisplayMediaRequests,
  systemAudioPath,
} from "./listen/audio-sources";
import { createLeaseClient } from "./listen/stt/lease-client";
import { createAudioStreams } from "./listen/stt/audio-streams";
import { createSystemAudioDump } from "./listen/stt/system-audio-dump";
import { productionSttTiming } from "./listen/stt/stt-timing";
import { createInsightsService } from "./listen/summary/insights-service";
import { logger } from "./logger/logger";
import { registerIpc } from "./register-ipc";
import { startDashboard } from "./dashboard/start-dashboard";
import { whisperAppFetch } from "./whisper-app/whisper-app-fetch";
import {
  BUILD_DSN,
  startDecision,
  startErrorReports,
} from "./error-reports/error-reports";
import { userIdOf } from "./auth/current-user";
import os from "os";

const log = logger.child({ module: "Main" });
const shutdownLog = logger.child({ module: "Shutdown" });

const isDevelopment = env.NODE_ENV === "development";

const errorReports = startErrorReports({
  start: startDecision({
    isPackaged: app.isPackaged,
    sendInDev: env.SEND_ERROR_REPORTS_IN_DEV,
    dsn: BUILD_DSN,
  }),
  store: new Store({ name: "error-reports", defaults: { enabled: true } }),
  homeDir: os.homedir(),
  log: logger.child({ module: "ErrorReports" }),
});

const deepLinks = setupDeepLinks({
  app,
  windows,
  platform: process.platform,
  argv: process.argv,
  execPath: process.execPath,
  defaultApp: Boolean(process.defaultApp),
});

let isShuttingDown = false;
let listenService: ListenService | null = null;
let database: Database.Database | null = null;

const RELEASE_URL =
  "https://github.com/ThanosKa/whisper-desktop/releases/latest";

void app.whenReady().then(async () => {
  startAutoUpdate({
    updater: autoUpdater,
    windows,
    currentVersion: app.getVersion(),
    releaseUrl: RELEASE_URL,
    isDevelopment,
  });
  handleDisplayMediaRequests({
    session: session.defaultSession,
    desktopCapturer,
    windows,
  });

  try {
    database = openDatabase({
      path: path.join(app.getPath("userData"), "whisper.db"),
    });

    const repositories = createRepositories({ db: database });
    const fetchWhisperApp = whisperAppFetch({
      fetch: (input, init) => fetch(input, init),
      versions: {
        appVersion: app.getVersion(),
        osVersion: process.getSystemVersion(),
      },
    });
    const auth = await startAuth({
      store: new Store<Record<string, unknown>>({ name: "auth-session" }),
      apiBaseUrl: env.API_BASE_URL,
      fetch: fetchWhisperApp,
      openBrowser: (url) => shell.openExternal(url),
      users: repositories.user,
      sessions: repositories.session,
    });
    const whisperApp = {
      apiBaseUrl: env.API_BASE_URL,
      fetch: fetchWhisperApp,
      currentUser: auth.currentUser,
    };
    const credits = createCredits({ ...whisperApp, windows });
    const aiSettings = createAiSettings({ ...whisperApp, windows });
    const account = createAccountRefresh({ credits, aiSettings });
    const agent = createAgentClient({
      ...whisperApp,
      onCredits: credits.afterCall,
      onFailure: account.afterFailure,
    });
    account.refresh();
    app.on("browser-window-focus", () => account.onWindowFocus());
    const listenAgent = createListenAgent({
      client: agent,
      settings: aiSettings,
    });

    const presets = createPresets({
      repository: repositories.preset,
      store: new Store<Record<string, unknown>>({
        name: "whisper-settings",
        defaults: { users: {} },
      }),
      currentUser: auth.currentUser,
      windows,
    });
    const tuning = readTuningConfig({ file: USER_CONFIG_FILE });
    const listen = createListenService({
      createAudioStreams: (events) =>
        createAudioStreams({
          leaseClient: createLeaseClient({
            apiBaseUrl: env.API_BASE_URL,
            fetch: fetchWhisperApp,
            currentUser: auth.currentUser,
          }),
          sonioxUrl: env.SONIOX_WS_URL ?? tuning.sonioxWsUrl,
          timing: productionSttTiming,
          maxUtteranceChars: Math.max(0, tuning.maxUtteranceChars),
          systemAudio: createSystemAudioDump({ path: systemAudioPath }),
          events,
        }),
      insightsService: createInsightsService({
        listenAgent,
        sessions: repositories.session,
        conversations: repositories.conversations,
        presets,
        windows,
        triggers: {
          analysisStep: tuning.analysisStep,
          recapStep: tuning.recapStep,
          smartTrigger: tuning.smartTrigger,
        },
      }),
      repositories,
      presets,
      listenAgent,
      windows,
      currentUser: auth.currentUser,
    });
    listenService = listen;
    const askService = createAskService({
      repositories,
      agent,
      aiSettings,
      windows,
      currentUser: auth.currentUser,
      listenHistory: listen,
      captureScreen: createScreenCapture({
        platform: process.platform,
        capturer: desktopCapturer,
        images: nativeImage,
        windows,
      }),
    });
    errorReports.setUserId(userIdOf(auth.currentUser()));
    auth.subscribe((user) => {
      errorReports.setUserId(userIdOf(user));
      askService.newChat();
      account.refresh();
    });
    const shortcutsService = createShortcutsService({
      globalShortcut,
      windows,
      ask: askService,
    });

    const dashboardUrl = await startDashboard({
      auth,
      repositories,
      settingsService: presets,
    });
    log.info({ dashboardUrl }, "Dashboard listening");

    registerIpc({
      quit: () => app.quit(),
      auth,
      windows,
      permissionService: createPermissionService({
        systemPreferences,
        shell,
        desktopCapturer,
        platform: process.platform,
      }),
      updater: autoUpdater,
      isDevelopment,
      presets,
      shortcutsService,
      aiSettings,
      credits,
      errorReports,
      askService,
      listenService: listen,
      dashboardUrl,
    });

    const overlayHooks = {
      registerShortcuts: () => shortcutsService.registerShortcuts(),
      closeAskIfEmpty: () => askService.closeIfEmpty(),
    };
    followDisplays();
    openOverlay(overlayHooks);
    app.on("activate", () => {
      if (windows.openWindowNames().length === 0) openOverlay(overlayHooks);
    });

    deepLinks.start({ auth, dashboardUrl });

    void (async () => {
      try {
        log.info("Starting recovery bootstrap");
        await listen.bootstrapRecovery();
        log.info("Recovery bootstrap complete");
      } catch (err) {
        log.error({ err }, "Recovery bootstrap failed");
      }
    })();
  } catch (err) {
    if (err instanceof NewerDatabaseError) {
      log.error({ err }, "Database is from a newer build");
      const { response } = await dialog.showMessageBox({
        type: "warning",
        title: "Update Whisper",
        message: "Update Whisper to open your conversations",
        detail:
          "Your conversations were saved by a newer version of Whisper. Install the latest version to open them.",
        buttons: ["Open download page", "Quit"],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        await shell
          .openExternal(RELEASE_URL)
          .catch((openErr: unknown) =>
            log.warn({ err: openErr }, "Could not open the download page"),
          );
      }
      app.quit();
      return;
    }
    if (err instanceof BackupError) {
      log.error({ err }, "Database backup before migrating failed");
      dialog.showErrorBox(
        "Not enough disk space",
        "Whisper needs to make a copy of your conversations before it updates them, and the copy could not be saved. Free some disk space, then open Whisper again.",
      );
      app.quit();
      return;
    }
    log.error(
      { err },
      "Database initialization failed - some features may not work",
    );
    dialog.showErrorBox(
      "Application Error",
      "A critical error occurred during startup. Some features might be disabled. Please restart the application.",
    );
  }
});

const onBeforeQuit = async ({ event }: { event: Electron.Event }) => {
  if (isShuttingDown) {
    shutdownLog.info("Shutdown already in progress, allowing quit");
    return;
  }

  shutdownLog.info("App is about to quit. Starting graceful shutdown");

  isShuttingDown = true;

  event.preventDefault();

  try {
    await listenService?.stopAudioCapture();
    shutdownLog.info("Audio capture stopped");

    try {
      database?.close();
      shutdownLog.info("Database connections closed");
    } catch (closeError) {
      shutdownLog.warn({ err: closeError }, "Error closing database");
    }

    shutdownLog.info("Graceful shutdown completed successfully");
  } catch (error) {
    shutdownLog.error({ err: error }, "Error during graceful shutdown");
  } finally {
    shutdownLog.info("Exiting application");
    app.exit(0);
  }
};

app.on("before-quit", (event) => void onBeforeQuit({ event }));
