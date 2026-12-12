import { beforeEach, describe, expect, test } from "vitest";
import { createAiSettings } from "@/main/agent/ai-settings";
import { createCredits } from "@/main/credits/credits";
import { startErrorReports } from "@/main/error-reports/error-reports";
import { registerSettingsIpc } from "@/main/settings/settings-ipc";
import { createTransparency } from "@/main/settings/transparency";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import { electronMock } from "@/tests/setup/electron-mocks";
import {
  CLIENT_VERSIONS,
  DEFAULT_AI_SETTINGS,
  DEFAULT_CREDITS,
  createFakeWhisperApp,
  type FakeWhisperApp,
} from "@/tests/support/fake-whisper-app";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

let server: FakeWhisperApp;
let credits: ReturnType<typeof createCredits>;
let errorReportsSaved: Map<string, unknown>;
let desktopSettingsSaved: Map<string, unknown>;

beforeEach(() => {
  server = createFakeWhisperApp();
  const whisperApp = {
    apiBaseUrl: server.baseUrl,
    fetch: whisperAppFetch({ fetch: server.fetch, versions: CLIENT_VERSIONS }),
    currentUser: () =>
      ({
        kind: "signedIn",
        sessionUuid: "ann-session",
        profile: { uid: "ann" },
      }) as const,
  };
  const windows = createWindowsRecorder();
  credits = createCredits({ ...whisperApp, windows });
  errorReportsSaved = new Map();
  desktopSettingsSaved = new Map();
  registerSettingsIpc({
    aiSettings: createAiSettings({ ...whisperApp, windows }),
    credits,
    errorReports: startErrorReports({
      start: { kind: "off", reason: "dev-build" },
      store: {
        get: (key) => errorReportsSaved.get(key),
        set: (key, enabled) => {
          errorReportsSaved.set(key, enabled);
        },
      },
      homeDir: "/Users/ann",
      log: { info: () => undefined },
    }),
    transparency: createTransparency({
      store: {
        get: (key) => desktopSettingsSaved.get(key),
        set: (key, value) => void desktopSettingsSaved.set(key, value),
      },
      windows,
    }),
  });
});

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

describe("registerSettingsIpc", () => {
  test("registers the nine Settings channels", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "settings:get-ai",
      "settings:get-app-version",
      "settings:get-credits",
      "settings:get-error-reports",
      "settings:get-transparency",
      "settings:open-data-folder",
      "settings:set-ai",
      "settings:set-error-reports",
      "settings:set-transparency",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("answers the app's version and opens the database folder", async () => {
    await expect(invoke("settings:get-app-version")).resolves.toBe("1.7.0");

    await expect(invoke("settings:open-data-folder")).resolves.toEqual({
      success: true,
    });
    expect(electronMock.shell.openPath).toHaveBeenCalledWith(
      "/mock/app/path/userData",
    );
  });

  test("answers the error reports switch, on by default, and saves a change", async () => {
    await expect(invoke("settings:get-error-reports")).resolves.toBe(true);

    await expect(
      invoke("settings:set-error-reports", { enabled: false }),
    ).resolves.toBe(false);

    await expect(invoke("settings:get-error-reports")).resolves.toBe(false);
    expect(errorReportsSaved.get("enabled")).toBe(false);
  });

  test("answers the transparency, 55 by default, and saves a change as a step of 5", async () => {
    await expect(invoke("settings:get-transparency")).resolves.toBe(55);

    await expect(
      invoke("settings:set-transparency", { transparency: 102 }),
    ).resolves.toBe(100);

    await expect(invoke("settings:get-transparency")).resolves.toBe(100);
    expect(desktopSettingsSaved.get("transparency")).toBe(100);
    await expect(
      invoke("settings:set-transparency", { transparency: "clear" }),
    ).rejects.toThrow(/settings:set-transparency/);
  });

  test("answers the last Credits balance, or none before it is read", async () => {
    await expect(invoke("settings:get-credits")).resolves.toBeNull();

    await credits.refresh();

    await expect(invoke("settings:get-credits")).resolves.toMatchObject({
      balance: DEFAULT_CREDITS.balance,
    });
  });

  test("reads and saves the model and effort for Ask and Listen", async () => {
    await expect(invoke("settings:get-ai")).resolves.toEqual({
      kind: "loaded",
      settings: DEFAULT_AI_SETTINGS,
    });

    const change = {
      ask: { model: "claude-sonnet-5-5", effort: "high" },
      listen: { model: "claude-haiku-5-5", effort: "low" },
    };
    await expect(invoke("settings:set-ai", change)).resolves.toEqual({
      kind: "loaded",
      settings: { ...DEFAULT_AI_SETTINGS, ...change },
    });
    expect(server.aiSettings).toMatchObject(change);
  });

  test("refuses a model that is not one of Whisper's, before asking the server", async () => {
    await expect(
      invoke("settings:set-ai", {
        ask: { model: "gpt-5", effort: "high" },
        listen: { model: "claude-haiku-5-5", effort: "low" },
      }),
    ).rejects.toThrow(/settings:set-ai/);
    expect(server.requests).toEqual([]);
  });
});
