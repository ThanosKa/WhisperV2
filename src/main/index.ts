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
import { openDatabase } from "./db/database";
import { createShutdown, reportStartupFailure } from "./app-lifecycle";
import { createRepositories } from "./db/create-repositories";
import { createAskService } from "./ask/ask-service";
import { createScreenCapture } from "./ask/screen-capture";
import { createAgentClient } from "./agent/agent-client";
import { createAiSettings } from "./agent/ai-settings";
import { createChatTitles } from "./agent/chat-titles";
import { createCredits } from "./credits/credits";
import { createAccountRefresh } from "./credits/account-refresh";
import { createListenAgent } from "./agent/listen-agent";
import { startAuth } from "./auth/auth";
import { createPermissionService } from "./permissions/permission-service";
import { createPresets } from "./presets/presets";
import { createTransparency } from "./settings/transparency";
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

const RELEASE_URL =
  "https://github.com/ThanosKa/whisper-desktop/releases/latest";
const toClose: {
  listen: ListenService | null;
  database: Database.Database | null;
} = { listen: null, database: null };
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
    const database = openDatabase({
      path: path.join(app.getPath("userData"), "whisper.db"),
    });

    toClose.database = database;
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
      currentUser: auth.currentUser,
    });

    const desktopSettings = new Store<Record<string, unknown>>({
      name: "whisper-settings",
      defaults: { users: {} },
    });
    const presets = createPresets({
      repository: repositories.preset,
      store: desktopSettings,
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
          questionRound: tuning.questionRound,
        },
        now: Date.now,
      }),
      repositories,
      presets,
      listenAgent,
      windows,
      currentUser: auth.currentUser,
      onUserChange: auth.subscribe,
    });
    toClose.listen = listen;
    const askService = createAskService({
      repositories,
      agent,
      aiSettings,
      titles: createChatTitles(whisperApp),
      windows,
      currentUser: auth.currentUser,
      listenHistory: listen,
      presets,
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
      askService.userChanged();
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
      liveSessionId: () => listen.getCurrentSessionData().sessionId,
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
      transparency: createTransparency({ store: desktopSettings, windows }),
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
    await reportStartupFailure({
      err,
      dialogs: {
        ask: (question) => dialog.showMessageBox(question),
        fail: ({ title, content }) => dialog.showErrorBox(title, content),
      },
      openReleasePage: () => shell.openExternal(RELEASE_URL),
      quit: () => app.quit(),
      log,
    });
  }
});
const onBeforeQuit = createShutdown({
  stopCapture: async () => {
    await toClose.listen?.stopAudioCapture();
  },
  closeDatabase: () => toClose.database?.close(),
  exit: () => app.exit(0),
  log: shutdownLog,
});
app.on("before-quit", (event) => void onBeforeQuit(event));
