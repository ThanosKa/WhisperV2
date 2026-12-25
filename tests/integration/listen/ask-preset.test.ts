import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createAgentClient } from "@/main/agent/agent-client";
import { createAiSettings } from "@/main/agent/ai-settings";
import { createChatTitles } from "@/main/agent/chat-titles";
import { createAskService, type AskService } from "@/main/ask/ask-service";
import { registerListenIpc } from "@/main/listen/listen-ipc";
import { whisperAppFetch } from "@/main/whisper-app/whisper-app-fetch";
import { answer } from "@/tests/support/agent-events";
import { CLIENT_VERSIONS } from "@/tests/support/fake-whisper-app";
import { fromRenderer } from "@/tests/support/from-renderer";
import { buildListen, type ListenWorld } from "@/tests/support/listen-setup";

const NO_SONIOX = "ws://127.0.0.1:1";
const NEXT_PILL = "✨ What should I say next?";

let w: ListenWorld;
let ask: AskService;

const launch = () => {
  w.listenService = w.restart();
  registerListenIpc({ listenService: w.listenService, presets: w.presets });
  const whisperApp = {
    apiBaseUrl: w.whisperApp.baseUrl,
    fetch: whisperAppFetch({
      fetch: w.whisperApp.fetch,
      versions: CLIENT_VERSIONS,
    }),
    currentUser: () => w.user.current,
  };
  ask = createAskService({
    repositories: w.repositories,
    agent: createAgentClient(whisperApp),
    aiSettings: createAiSettings({ ...whisperApp, windows: w.windows }),
    titles: createChatTitles(whisperApp),
    windows: w.windows,
    currentUser: whisperApp.currentUser,
    listenHistory: w.listenService,
    presets: w.presets,
    captureScreen: async () => null,
  });
};

const choose = (presetId: string) =>
  fromRenderer({
    method: "handle",
    channel: "listen:set-analysis-preset",
    args: [{ presetId }],
  });

const personalize = ({ id, text }: { id: string; text: string }) =>
  w.repositories.preset.update({
    id,
    changes: { append_text: text },
    userId: "user-1",
  });

const sentInstructions = () =>
  w.whisperApp
    .agentRequests()
    .map(({ presetId, role }) => ({ presetId, role }));

beforeEach(() => {
  w = buildListen({ sonioxUrl: NO_SONIOX });
  w.windows.open("ask", { visible: true });
  launch();
});

afterEach(async () => {
  await w.listenService.stopAudioCapture();
  w.closeDatabase();
});

describe("the Preset a Pill's question is asked with", () => {
  test("is the stored one after a restart, before any Listen session", async () => {
    personalize({ id: "sales", text: "We sell to dental clinics." });
    await choose("sales");
    launch();

    await ask.askFromSummary({ userPrompt: NEXT_PILL });

    expect(sentInstructions()).toEqual([
      {
        presetId: "sales_next",
        role: expect.stringMatching(/sales.*We sell to dental clinics\.$/is),
      },
    ]);
  });

  test("changes in an open Ask chat as soon as another Preset is chosen", async () => {
    await choose("sales");
    w.whisperApp.answerAgentWith({ chunks: answer("Ask for the budget.") });
    await ask.askFromSummary({ userPrompt: NEXT_PILL });

    await choose("recruiting");
    await ask.askFromAskWindow({
      userPrompt: "And after that?",
      useScreenCapture: false,
    });

    const [first, second] = w.whisperApp.agentRequests();
    expect(second?.conversationId).toBe(first?.conversationId);
    expect(sentInstructions()).toEqual([
      { presetId: "sales_next", role: expect.stringContaining("sales") },
      {
        presetId: "recruiting_should_say_next",
        role: expect.stringContaining("recruiting assistant"),
      },
    ]);
  });

  test("a chat opened by typing in Ask stays without a Preset", async () => {
    await choose("sales");
    w.whisperApp.answerAgentWith({ chunks: answer("Hello.") });
    await ask.askFromAskWindow({ userPrompt: "Hi", useScreenCapture: false });
    await choose("recruiting");
    await ask.askFromSummary({ userPrompt: NEXT_PILL });

    expect(sentInstructions()).toEqual([
      { presetId: "whisper", role: null },
      { presetId: "whisper", role: null },
    ]);
  });
});
