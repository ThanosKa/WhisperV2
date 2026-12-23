import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { registerAskIpc } from "@/main/ask/ask-ipc";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";
import { answer, textEvent } from "@/tests/support/agent-events";
import { createAskSetup, lastQuestion } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
  registerAskIpc({ askService: ask.askService });
});

afterEach(() => ask.close());

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

describe("registerAskIpc", () => {
  test("registers the twelve Ask channels", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "ask:close",
      "ask:delete-chat",
      "ask:interrupt-stream",
      "ask:list-chats",
      "ask:new-chat",
      "ask:open-chat",
      "ask:rename-chat",
      "ask:send-question",
      "ask:set-use-screen-capture",
      "ask:toggle",
      "ask:use-model",
      "listen:send-question-from-summary",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("a question from the Ask window goes with a screenshot unless the window says otherwise; its web search switch is ignored", async () => {
    await expect(
      invoke("ask:send-question", { text: "What is this?" }),
    ).resolves.toEqual({ success: true });
    expect(ask.screen.captures).toBe(1);

    await invoke("ask:send-question", {
      text: "And now?",
      useScreenCapture: false,
      webSearchEnabled: true,
    });
    expect(ask.screen.captures).toBe(1);
    expect(lastQuestion(ask.lastSent())).toEqual({
      text: "And now?",
      images: 0,
    });
  });

  test("a new chat empties the thread, and the next question starts a new conversation", async () => {
    await invoke("ask:send-question", { text: "One", useScreenCapture: false });

    await expect(invoke("ask:new-chat")).resolves.toBeUndefined();
    expect(ask.lastState().thread).toEqual([]);

    await invoke("ask:send-question", { text: "Two", useScreenCapture: false });
    const [first, second] = ask.sent();
    expect(second?.conversationId).not.toBe(first?.conversationId);
  });

  test("a past chat can be listed, renamed, opened again and deleted", async () => {
    await invoke("ask:send-question", {
      text: "Where is the key?",
      useScreenCapture: false,
    });
    const chatId = ask.lastState().chat?.id;
    await invoke("ask:new-chat");

    await expect(
      invoke("ask:rename-chat", { chatId, title: "  The spare key " }),
    ).resolves.toEqual({ success: true });
    await expect(invoke("ask:list-chats", { query: "" })).resolves.toEqual([
      expect.objectContaining({ id: chatId, title: "The spare key" }),
    ]);

    await expect(invoke("ask:open-chat", { chatId })).resolves.toEqual({
      success: true,
    });
    expect(ask.lastState().thread).toEqual([
      expect.objectContaining({ question: "Where is the key?" }),
    ]);

    await expect(invoke("ask:delete-chat", { chatId })).resolves.toEqual({
      success: true,
    });
    expect(ask.lastState().thread).toEqual([]);
    await expect(invoke("ask:list-chats", { query: "" })).resolves.toEqual([]);
    await expect(invoke("ask:open-chat", { chatId })).resolves.toEqual({
      success: false,
      error: "This chat is no longer here.",
    });
  });

  test("a question from the summary is routed by the Listen preset, with the transcript", async () => {
    ask.preset.id = "sales";
    ask.listen.history = ["them: what does it cost?"];
    ask.answerWith(answer("Ten euros"));

    await expect(
      invoke("listen:send-question-from-summary", {
        text: "✨ What should I say next?",
      }),
    ).resolves.toEqual({ success: true });

    expect(ask.firstSent().presetId).toBe("sales_next");
    expect(lastQuestion(ask.firstSent()).text).toContain(
      "them: what does it cost?",
    );
    expect(ask.answerText()).toBe("Ten euros");
  });

  test("turning screen capture off in the Ask window is what Cmd+Enter then uses", async () => {
    await invoke("ask:set-use-screen-capture", { useScreenCapture: false });

    await ask.askService.nextStep();

    expect(ask.screen.captures).toBe(0);
  });

  test("rejects a screen capture value that is not a boolean, and keeps the setting", async () => {
    await expect(
      invoke("ask:set-use-screen-capture", { useScreenCapture: "no" }),
    ).rejects.toThrow(/ask:set-use-screen-capture/);

    await ask.askService.nextStep();
    expect(ask.screen.captures).toBe(1);
  });

  test("the Ask button hides the window, and closing it answers success", async () => {
    await invoke("ask:toggle");
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);

    await expect(invoke("ask:close")).resolves.toEqual({
      success: true,
    });
  });

  test("interrupting stops the answer being streamed", async () => {
    ask.server.answerAgentWith({
      chunks: [textEvent("Once upon")],
      end: "hold",
    });
    const sending = invoke("ask:send-question", {
      text: "A story",
      useScreenCapture: false,
    });
    await expect.poll(() => ask.answerText()).toBe("Once upon");

    await invoke("ask:interrupt-stream");

    await expect(sending).resolves.toEqual({ success: true });
    expect(ask.lastTurn().answer).toEqual({
      kind: "interrupted",
      text: "Once upon",
      thinking: "",
      thinkingMs: null,
      citations: [],
    });
  });

  test("another model chosen in Ask starts a new chat, and the same one goes on", async () => {
    await invoke("ask:send-question", { text: "One", useScreenCapture: false });
    const running = ask.lastState().chat?.ai.model;

    await expect(invoke("ask:use-model", { model: running })).resolves.toEqual({
      startedNewChat: false,
    });
    expect(ask.lastState().thread).toHaveLength(1);

    await expect(
      invoke("ask:use-model", { model: "claude-haiku-5-5" }),
    ).resolves.toEqual({ startedNewChat: true });
    expect(ask.lastState()).toMatchObject({ chat: null, thread: [] });
  });

  test("a model that is not one of Whisper's is refused, and the chat goes on", async () => {
    await invoke("ask:send-question", { text: "One", useScreenCapture: false });

    await expect(invoke("ask:use-model", { model: "gpt-5" })).rejects.toThrow(
      /ask:use-model/,
    );
    expect(ask.lastState().thread).toHaveLength(1);
  });
});
