import Store from "electron-store";
import { vi } from "vitest";
import type { CurrentUser } from "@/main/auth/current-user";
import { tuningConfigFromUserConfig } from "@/main/config/config";
import {
  createRepositories,
  type Repositories,
} from "@/main/db/create-repositories";
import { openDatabase } from "@/main/db/database";
import {
  createListenService,
  type ListenService,
} from "@/main/listen/listen-service";
import { createLeaseClient } from "@/main/listen/stt/lease-client";
import { createAudioStreams } from "@/main/listen/stt/audio-streams";
import { createSystemAudioDump } from "@/main/listen/stt/system-audio-dump";
import { productionSttTiming } from "@/main/listen/stt/stt-timing";
import { createInsightsService } from "@/main/listen/summary/insights-service";
import { createLlmClient, type LlmClient } from "@/main/llm/llm-client";
import { createPresets, type Presets } from "@/main/presets/presets";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import type { FakeSoniox } from "./fake-soniox";
import { CLIENT_VERSIONS, createFakeWhisperApp } from "./fake-whisper-app";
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
  presets: Presets;
  windows: WindowsRecorder;
  chat: ReturnType<typeof vi.fn<LlmClient["chat"]>>;
  user: { current: CurrentUser };
  whisperApp: ReturnType<typeof createFakeWhisperApp>;
  restart: () => ListenService;
  closeDatabase: () => void;
};

export function openListenDatabase(): {
  repositories: Repositories;
  close: () => void;
} {
  const db = openDatabase({ path: ":memory:" });
  return { repositories: createRepositories({ db }), close: () => db.close() };
}

export function buildListen({
  sonioxUrl,
  chatThrough = "mock",
}: {
  sonioxUrl: string;
  chatThrough?: "mock" | "whisperApp";
}): ListenWorld {
  const db = openDatabase({ path: ":memory:" });
  const repositories = createRepositories({ db });
  const windows = createWindowsRecorder({ open: ["header", "listen"] });
  const chat = vi.fn<LlmClient["chat"]>(async () => ({ content: "{}" }));
  const user = { current: signedIn };
  const currentUser = () => user.current;
  const presets = createPresets({
    repository: repositories.preset,
    store: new Store(),
    currentUser,
    windows,
  });
  const config = tuningConfigFromUserConfig({ userConfig: undefined });
  const whisperApp = createFakeWhisperApp();
  const fetch = whisperAppFetch({
    fetch: whisperApp.fetch,
    versions: CLIENT_VERSIONS,
  });
  const llm =
    chatThrough === "whisperApp"
      ? createLlmClient({ apiBaseUrl: whisperApp.baseUrl, fetch, currentUser })
      : { chat };

  const build = () =>
    createListenService({
      createAudioStreams: (events) =>
        createAudioStreams({
          leaseClient: createLeaseClient({
            apiBaseUrl: whisperApp.baseUrl,
            fetch,
            currentUser,
          }),
          sonioxUrl,
          timing: productionSttTiming,
          maxUtteranceChars: config.maxUtteranceChars,
          systemAudio: createSystemAudioDump({
            path: () => "/no/SystemAudioDump",
          }),
          events,
        }),
      insightsService: createInsightsService({
        llm,
        sessions: repositories.session,
        conversations: repositories.conversations,
        presets,
        windows,
        triggers: config,
      }),
      repositories,
      presets,
      llm,
      windows,
      currentUser,
    });

  return {
    listenService: build(),
    repositories,
    presets,
    windows,
    chat,
    user,
    whisperApp,
    restart: build,
    closeDatabase: () => db.close(),
  };
}

export async function closeSoniox({
  soniox,
  listenService,
}: {
  soniox: FakeSoniox;
  listenService: ListenService;
}): Promise<void> {
  await listenService.stopAudioCapture();
  soniox.connections.forEach((connection) => connection.terminate());
  await Promise.all(soniox.connections.map((connection) => connection.closed));
  await new Promise((resolve) => setTimeout(resolve, 20));
  soniox.connections.length = 0;
}

export function holdAnswers({
  chat,
}: Pick<ListenWorld, "chat">): (answer?: string) => void {
  const pending: PromiseWithResolvers<{ content: string }>[] = [];
  chat.mockImplementation(() => {
    const held = Promise.withResolvers<{ content: string }>();
    pending.push(held);
    return held.promise;
  });
  return (answer) =>
    pending
      .splice(0)
      .forEach((held) =>
        answer === undefined
          ? held.reject(new Error("No answer"))
          : held.resolve({ content: answer }),
      );
}
