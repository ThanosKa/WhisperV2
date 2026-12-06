import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { registerAskIpc } from "@/main/ask/ask-ipc";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";
import { token } from "@/tests/support/fake-llm";
import { createAskSetup } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
  registerAskIpc({ askService: ask.askService });
});

afterEach(() => ask.close());

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

describe("registerAskIpc", () => {
  test("registers the six Ask channels", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "ask:close",
      "ask:interrupt-stream",
      "ask:send-question",
      "ask:set-use-screen-capture",
      "ask:toggle",
      "listen:send-question-from-summary",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("a question from the Ask window goes with a screenshot and without a search, unless the window says otherwise", async () => {
    await expect(
      invoke("ask:send-question", { text: "What is this?" }),
    ).resolves.toEqual({ success: true });
    expect(ask.screen.captures).toBe(1);
    expect(ask.llm.payloads[0]).not.toHaveProperty("forceSearch");

    await invoke("ask:send-question", {
      text: "And now?",
      useScreenCapture: false,
      webSearchEnabled: true,
    });
    expect(ask.screen.captures).toBe(1);
    expect(ask.llm.payloads[1]).toMatchObject({
      userContent: "And now?",
      forceSearch: true,
    });
  });

  test("a question from the summary is routed by the Listen preset, with the transcript", async () => {
    ask.listen.presetId = "sales";
    ask.listen.history = ["them: what does it cost?"];
    ask.llm.answer({ events: [token("Ten euros"), "[DONE]"] });

    await expect(
      invoke("listen:send-question-from-summary", {
        text: "✨ What should I say next?",
      }),
    ).resolves.toEqual({ success: true });

    expect(ask.llm.payloads[0]).toMatchObject({
      profile: "sales_next",
      context: { transcript: "them: what does it cost?" },
    });
    expect(ask.answerText()).toBe("Ten euros");
  });

  test("turning screen capture off in the Ask window is what Cmd+Enter then uses", async () => {
    await invoke("ask:set-use-screen-capture", { useScreenCapture: false });

    await ask.askService.toggleAskWindow({ fromShortcut: true });

    expect(ask.screen.captures).toBe(0);
  });

  test("rejects a screen capture value that is not a boolean, and keeps the setting", async () => {
    await expect(
      invoke("ask:set-use-screen-capture", { useScreenCapture: "no" }),
    ).rejects.toThrow(/ask:set-use-screen-capture/);

    expect(ask.askService.getState().useScreenCapture).toBe(true);
  });

  test("the Ask button hides the window, and closing it answers success", async () => {
    await invoke("ask:toggle");
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);

    await expect(invoke("ask:close")).resolves.toEqual({
      success: true,
    });
  });

  test("interrupting stops the answer being streamed", async () => {
    ask.llm.holdOpen({ events: [token("Once upon")] });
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
      citations: [],
    });
  });
});
