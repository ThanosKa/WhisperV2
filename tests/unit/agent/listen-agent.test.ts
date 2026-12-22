import { expect, test } from "vitest";
import type { CurrentUser } from "@/main/auth/current-user";
import { createAgentClient } from "@/main/agent/agent-client";
import { createAiSettings } from "@/main/agent/ai-settings";
import {
  createListenAgent,
  LISTEN_AGENT_TIMEOUT_MS,
  type ListenAsk,
} from "@/main/agent/listen-agent";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import { answer, doneEvent } from "@/tests/support/agent-events";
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

const listenAgentOn = ({
  timeoutMs = LISTEN_AGENT_TIMEOUT_MS,
}: { timeoutMs?: number } = {}) => {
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
    timeoutMs,
  });
  return { whisperApp, agent };
};

test("a Listen call the server never finishes fails as network once its time is up", async () => {
  const { whisperApp, agent } = listenAgentOn({ timeoutMs: 50 });
  whisperApp.answerAgentWith({ chunks: [], end: "hold" });

  await expect(
    agent.answer({
      kind: "summary",
      presetId: "comprehensive_summary",
      personalization: "",
      transcript: "Me: hello",
    }),
  ).resolves.toEqual({
    kind: "failed",
    failure: { code: "network", message: "The server did not answer in time." },
  });
});

test("a summary sends the Personalization when there is one and leaves it out when there is none", async () => {
  const { whisperApp, agent } = listenAgentOn();
  whisperApp.answerAgentWith({ chunks: answer("{}") });
  whisperApp.answerAgentWith({ chunks: answer("{}") });

  for (const personalization of ["We sell DeskVault.", ""])
    await agent.answer({
      kind: "summary",
      presetId: "comprehensive_summary",
      personalization,
      transcript: "Me: hello",
    });

  const [withIt, without] = whisperApp.agentRequests();
  expect(withIt?.personalization).toBe("We sell DeskVault.");
  expect(without).not.toHaveProperty("personalization");
});

test("an answer cut off at its length limit fails instead of passing as whole", async () => {
  const { whisperApp, agent } = listenAgentOn();
  whisperApp.answerAgentWith({
    chunks: [
      doneEvent({
        assistantContent: [{ type: "text", text: '{"tldr":"Half' }],
        stopReason: "max_tokens",
      }),
    ],
  });

  await expect(
    agent.answer({
      kind: "summary",
      presetId: "comprehensive_summary",
      personalization: "",
      transcript: "Me: hello",
    }),
  ).resolves.toMatchObject({ kind: "failed", failure: { code: "cut_off" } });
});

test("an analysis sends the question in its own block after the transcription only when there is one", async () => {
  const { whisperApp, agent } = listenAgentOn();
  whisperApp.answerAgentWith({ chunks: answer("{}") });
  whisperApp.answerAgentWith({ chunks: answer("{}") });
  const ask: Extract<ListenAsk, { kind: "listen_analysis" }> = {
    kind: "listen_analysis",
    presetId: "sales_analysis",
    role: "",
    previousItems: ["❓ Who decides?"],
    transcript: "me: hello\nthem: How much is it per month?",
    question: null,
  };

  await agent.answer({ ...ask, question: "them: How much is it per month?" });
  await agent.answer(ask);

  const [withIt, without] = whisperApp
    .agentRequests()
    .map((request) => request?.messages[0]?.content);
  expect(withIt).toBe(
    "<previous>\n❓ Who decides?\n</previous>\n\n<transcription>\nme: hello\nthem: How much is it per month?\n</transcription>\n\n<question>\nthem: How much is it per month?\n</question>",
  );
  expect(without).toBe(
    "<previous>\n❓ Who decides?\n</previous>\n\n<transcription>\nme: hello\nthem: How much is it per month?\n</transcription>",
  );
});
