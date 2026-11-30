import Store from "electron-store";
import { vi } from "vitest";
import type { CurrentUser } from "@/main/db/current-user";
import { settingsFromUserConfig } from "@/main/config/config";
import {
  createRepositories,
  type Repositories,
} from "@/main/db/create-repositories";
import { sqliteClient } from "@/main/db/sqlite-client";
import {
  createListenService,
  type ListenService,
} from "@/main/listen/listen-service";
import { createLeaseClient } from "@/main/listen/stt/lease-client";
import { createSttService } from "@/main/listen/stt/stt-service";
import { productionSttTiming } from "@/main/listen/stt/stt-timing";
import { createSummaryService } from "@/main/listen/summary/summary-service";
import type { LlmClient } from "@/main/llm/llm-client";
import {
  createSettingsService,
  type SettingsService,
} from "@/main/settings/settings-service";
import type { FakeRelay } from "./fake-relay";
import { createFakeWhisperApp } from "./fake-whisper-app";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "./windows-recorder";

export const signedIn: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "desktop-session-uuid",
  profile: { uid: "user-1" },
};

export type ListenWorld = {
  listenService: ListenService;
  repositories: Repositories;
  settingsService: SettingsService;
  windows: WindowsRecorder;
  chat: ReturnType<typeof vi.fn<LlmClient["chat"]>>;
  user: { current: CurrentUser };
  whisperApp: ReturnType<typeof createFakeWhisperApp>;
  restart: () => ListenService;
};

export function openListenDatabase(): Repositories {
  sqliteClient.connect(":memory:");
  sqliteClient.initTables();
  return createRepositories({ db: sqliteClient.getDb() });
}

export function buildListen({ sonioxUrl }: { sonioxUrl: string }): ListenWorld {
  const repositories = openListenDatabase();
  const windows = createWindowsRecorder({ open: ["header", "listen"] });
  const chat = vi.fn<LlmClient["chat"]>(async () => ({ content: "{}" }));
  const user = { current: signedIn };
  const currentUser = () => user.current;
  const settingsService = createSettingsService({
    store: new Store(),
    repository: repositories.settings,
    currentUser,
    windows,
  });
  const config = settingsFromUserConfig({ userConfig: undefined });
  const whisperApp = createFakeWhisperApp();

  const build = () =>
    createListenService({
      sttService: createSttService({
        leaseClient: createLeaseClient({
          apiBaseUrl: whisperApp.baseUrl,
          fetch: whisperApp.fetch,
          currentUser,
        }),
        sonioxUrl,
        timing: productionSttTiming,
        maxUtteranceChars: config.maxUtteranceChars,
        languageOverride: undefined,
        systemAudioPath: () => "/no/SystemAudioDump",
        windows,
      }),
      summaryService: createSummaryService({
        llm: { chat },
        sessions: repositories.session,
        summaries: repositories.summary,
        presets: settingsService,
        windows,
        triggers: config,
      }),
      repositories,
      settings: settingsService,
      llm: { chat },
      windows,
      currentUser,
    });

  return {
    listenService: build(),
    repositories,
    settingsService,
    windows,
    chat,
    user,
    whisperApp,
    restart: build,
  };
}

/** Closes every relay socket and waits for the app to see it, so no late close reaches the next test. */
export async function closeRelay({
  relay,
  listenService,
}: {
  relay: FakeRelay;
  listenService: ListenService;
}): Promise<void> {
  await listenService.stopAudioCapture();
  relay.connections.forEach((connection) => connection.terminate());
  await Promise.all(relay.connections.map((connection) => connection.closed));
  await new Promise((resolve) => setTimeout(resolve, 20));
  relay.connections.length = 0;
}

export const closeListenDatabase = (): void => sqliteClient.close();
