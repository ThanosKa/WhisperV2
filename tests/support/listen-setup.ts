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
import { createAgentClient } from "@/main/agent/agent-client";
import { createAiSettings } from "@/main/agent/ai-settings";
import {
  createListenAgent,
  type ListenAgent,
  type ListenAnswer,
} from "@/main/agent/listen-agent";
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
  readonly presets: Presets;
  windows: WindowsRecorder;
  answer: ReturnType<typeof vi.fn<ListenAgent["answer"]>>;
  user: { current: CurrentUser };
  changeUser: (next: CurrentUser) => void;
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
  answerThrough = "mock",
}: {
  sonioxUrl: string;
  answerThrough?: "mock" | "whisperApp";
}): ListenWorld {
  const db = openDatabase({ path: ":memory:" });
  const repositories = createRepositories({ db });
  const windows = createWindowsRecorder({ open: ["header", "listen"] });
  const answer = vi.fn<ListenAgent["answer"]>(async () => ({
    kind: "answered",
    text: "{}",
  }));
  const user = { current: signedIn };
  const currentUser = () => user.current;
  let userListener: (user: CurrentUser) => void = () => undefined;
  const store = new Store();
  const openPresets = () =>
    createPresets({
      repository: repositories.preset,
      store,
      currentUser,
      windows,
    });
  let presets = openPresets();
  const config = tuningConfigFromUserConfig({ userConfig: undefined });
  const whisperApp = createFakeWhisperApp();
  const fetch = whisperAppFetch({
    fetch: whisperApp.fetch,
    versions: CLIENT_VERSIONS,
  });
  const whisperAppClient = {
    apiBaseUrl: whisperApp.baseUrl,
    fetch,
    currentUser,
  };
  const listenAgent =
    answerThrough === "whisperApp"
      ? createListenAgent({
          client: createAgentClient(whisperAppClient),
          settings: createAiSettings({ ...whisperAppClient, windows }),
          currentUser,
        })
      : { answer };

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
        listenAgent,
        sessions: repositories.session,
        conversations: repositories.conversations,
        presets,
        windows,
        triggers: config,
        now: Date.now,
      }),
      repositories,
      presets,
      listenAgent,
      windows,
      currentUser,
      onUserChange: (listener) => {
        userListener = listener;
      },
    });

  return {
    listenService: build(),
    repositories,
    get presets() {
      return presets;
    },
    windows,
    answer,
    user,
    changeUser: (next) => {
      user.current = next;
      userListener(next);
    },
    whisperApp,
    restart: () => {
      presets = openPresets();
      return build();
    },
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
  answer,
}: Pick<ListenWorld, "answer">): (text?: string) => void {
  const pending: PromiseWithResolvers<ListenAnswer>[] = [];
  answer.mockImplementation(() => {
    const held = Promise.withResolvers<ListenAnswer>();
    pending.push(held);
    return held.promise;
  });
  return (text) =>
    pending.splice(0).forEach((held) =>
      held.resolve(
        text === undefined
          ? {
              kind: "failed",
              failure: { code: "upstream", message: "No answer" },
            }
          : { kind: "answered", text },
      ),
    );
}
