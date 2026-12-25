import { afterEach, beforeEach, describe, expect, test } from "vitest";
import Store from "electron-store";
import { ipcChannels } from "@/shared/ipc-channels";
import { startAuth } from "@/main/auth/auth";
import { desktopCapturer, shell, systemPreferences } from "electron";
import { createPermissionService } from "@/main/permissions/permission-service";
import { createShortcutsService } from "@/main/shortcuts/shortcuts-service";
import { registerIpc } from "@/main/register-ipc";
import { electronMock } from "@/tests/setup/electron-mocks";
import { channelsRegisteredWith } from "@/tests/support/from-renderer";
import { createFakeWhisperApp } from "@/tests/support/fake-whisper-app";
import { buildListen } from "@/tests/support/listen-setup";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";
import { createAskSetup } from "@/tests/unit/ask/ask-setup";

let closeDatabases: (() => void)[] = [];

beforeEach(async () => {
  const windows = createWindowsRecorder();
  const whisperApp = createFakeWhisperApp();
  const auth = await startAuth({
    store: new Store(),
    apiBaseUrl: whisperApp.baseUrl,
    fetch: whisperApp.fetch,
    openBrowser: async () => undefined,
    sessions: { endAllActiveSessions: () => ({ changes: 0 }) },
  });
  const { askService, aiSettings, close: closeAsk } = createAskSetup();
  const { listenService, presets, closeDatabase } = buildListen({
    sonioxUrl: "ws://127.0.0.1:9",
  });
  closeDatabases = [closeAsk, closeDatabase];

  registerIpc({
    quit: () => undefined,
    auth,
    windows,
    permissionService: createPermissionService({
      systemPreferences,
      shell,
      desktopCapturer,
      platform: process.platform,
    }),
    updater: {
      checkForUpdatesAndNotify: () => Promise.resolve(null),
      quitAndInstall: () => undefined,
    },
    isDevelopment: false,
    presets,
    shortcutsService: createShortcutsService({
      globalShortcut: electronMock.globalShortcut,
      windows,
      ask: askService,
    }),
    askService,
    aiSettings,
    credits: { get: () => null },
    errorReports: { enabled: () => true, setEnabled: ({ enabled }) => enabled },
    transparency: { get: () => 55, set: ({ transparency }) => transparency },
    listenService,
    dashboardUrl: null,
  });
});

afterEach(() => {
  closeDatabases.forEach((close) => close());
});

describe("registerIpc", () => {
  test("registers a handler for every invoke channel in the list, once, and nothing else", () => {
    expect(channelsRegisteredWith("handle")).toEqual(
      Object.keys(ipcChannels.invoke).sort(),
    );
  });

  test("registers a listener for every send channel in the list, once, and nothing else", () => {
    expect(channelsRegisteredWith("on")).toEqual(
      Object.keys(ipcChannels.send).sort(),
    );
  });
});
