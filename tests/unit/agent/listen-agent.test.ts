import { expect, test } from "vitest";
import type { CurrentUser } from "@/main/auth/current-user";
import { createAgentClient } from "@/main/agent/agent-client";
import { createAiSettings } from "@/main/agent/ai-settings";
import { createListenAgent } from "@/main/agent/listen-agent";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import {
  CLIENT_VERSIONS,
  createFakeWhisperApp,
} from "@/tests/support/fake-whisper-app";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

const signedIn: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "session-1",
  profile: { uid: "ann" },
};

test("a Listen call the server never finishes fails as network once its time is up", async () => {
  const whisperApp = createFakeWhisperApp();
  const client = {
    apiBaseUrl: whisperApp.baseUrl,
    fetch: whisperAppFetch({
      fetch: whisperApp.fetch,
      versions: CLIENT_VERSIONS,
    }),
    currentUser: () => signedIn,
  };
  const agent = createListenAgent({
    client: createAgentClient(client),
    settings: createAiSettings({ ...client, windows: createWindowsRecorder() }),
    timeoutMs: 50,
  });
  whisperApp.answerAgentWith({ chunks: [], end: "hold" });

  await expect(
    agent.answer({
      kind: "summary",
      presetId: "comprehensive_summary",
      transcript: "Me: hello",
    }),
  ).resolves.toEqual({
    kind: "failed",
    failure: { code: "network", message: "The server did not answer in time." },
  });
});
