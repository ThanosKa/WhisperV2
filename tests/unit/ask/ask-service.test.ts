import { serialize } from "node:v8";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ScreenshotResult } from "@/main/ask/screen-capture";
import { answer, errorEvent, textEvent } from "@/tests/support/agent-events";
import { SCREENSHOT, createAskSetup, lastQuestion } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
});

afterEach(() => ask.close());

const answered = (...pieces: string[]) => ask.answerWith(answer(...pieces));

const typeInAsk = ({
  userPrompt,
  useScreenCapture = false,
}: {
  userPrompt: string;
  useScreenCapture?: boolean;
}) => ask.askService.askFromAskWindow({ userPrompt, useScreenCapture });

describe("a question typed in the Ask window", () => {
  test("streams the answer into the Ask window and saves both in a new, titled session", async () => {
    answered("Hello", " world");

    await expect(
      typeInAsk({
        userPrompt: "✨ what is the main topic of this meeting? And more.",
      }),
    ).resolves.toEqual({ success: true });

    expect(ask.states().map(({ thread }) => thread[0]?.answer)).toContainEqual({
      kind: "streaming",
      text: "Hello",
      citations: [],
      activity: null,
    });
    expect(ask.lastState().thread).toEqual([
      {
        id: expect.any(Number),
        question: "✨ what is the main topic of this meeting? And more.",
        answer: { kind: "done", text: "Hello world", citations: [] },
      },
    ]);
    expect(ask.savedSessions()).toEqual([
      expect.objectContaining({
        session_type: "ask",
        title: "What is the main topic of this meeting?",
        messages: [
          {
            role: "user",
            content: "✨ what is the main topic of this meeting? And more.",
          },
          { role: "assistant", content: "Hello world" },
        ],
      }),
    ]);
  });

  test("asks /api/agent as an Ask chat with the Ask model and effort, signed in", async () => {
    ask.server.aiSettings = {
      ...ask.server.aiSettings,
      ask: { model: "claude-sonnet-5-5", effort: "high" },
    };

    await typeInAsk({ userPrompt: "Hi" });

    expect(ask.firstSent()).toMatchObject({
      kind: "ask",
      promptVersion: "ask-v1",
      model: "claude-sonnet-5-5",
      effort: "high",
      presetId: "whisper",
      role: null,
      containerId: null,
    });
    expect(
      ask.server.received.find(({ path }) => path === "/api/agent")?.headers,
    ).toMatchObject({ "x-session-uuid": "ann-session" });
  });

  test("opens the question with today's date", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 7, 10));
    try {
      await typeInAsk({ userPrompt: "What day is it?" });
    } finally {
      vi.useRealTimers();
    }

    expect(ask.firstSent().messages).toEqual([
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Current Date: Monday, December 7, 2026\n\nWhat day is it?",
          },
        ],
      },
    ]);
  });

  test("titles the session with at most twelve words of the question", async () => {
    await typeInAsk({
      userPrompt:
        "one two three four five six seven eight nine ten eleven twelve thirteen",
    });

    expect(ask.savedSessions().map((session) => session.title)).toEqual([
      "One two three four five six seven eight nine ten eleven twelve",
    ]);
  });

  test("keeps digits, # and * in the session title", async () => {
    await typeInAsk({ userPrompt: "Q3 revenue #1 * 2 🚀" });

    expect(ask.savedSessions().map((session) => session.title)).toEqual([
      "Q3 revenue #1 * 2",
    ]);
  });

  test("drops the hidden tag characters of a flag like England's from the session title", async () => {
    await typeInAsk({
      userPrompt:
        "Go \u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F} team",
    });

    expect(ask.savedSessions().map((session) => session.title)).toEqual([
      "Go team",
    ]);
  });

  test('an empty question asks "Help me", and keeps the session\'s first title', async () => {
    await typeInAsk({ userPrompt: "   " });

    expect(lastQuestion(ask.firstSent()).text).toBe("Help me");
    expect(ask.savedSessions()).toEqual([
      expect.objectContaining({ title: expect.stringMatching(/^Session @ /) }),
    ]);
  });

  test("uses the generic whisper preset, with the transcript and without the role", async () => {
    ask.listen.presetId = "sales";
    ask.listen.roleText = "You are a sales assistant.";
    ask.listen.history = ["me: some context"];

    await typeInAsk({ userPrompt: "✨ What should I say next?" });

    expect(ask.firstSent()).toMatchObject({ presetId: "whisper", role: null });
    expect(lastQuestion(ask.firstSent()).text).toBe(
      "<transcription>\nme: some context\n</transcription>\n\n✨ What should I say next?",
    );
  });

  test("joins the open Listen session instead of starting one", async () => {
    const listenSession = ask.repositories.session.getOrCreateActive({
      userId: "ann",
      requestedType: "listen",
    });
    ask.listen.sessionId = listenSession;
    answered("Sure");

    await typeInAsk({ userPrompt: "Summarise" });

    expect(ask.savedSessions()).toEqual([
      expect.objectContaining({
        id: listenSession,
        session_type: "listen",
        messages: [
          { role: "user", content: "Summarise" },
          { role: "assistant", content: "Sure" },
        ],
      }),
    ]);
  });

  test("joins the current Listen session while an older one is still being summarized", async () => {
    const summarizing = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    const current = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    ask.listen.sessionId = current;
    answered("Sure");

    await typeInAsk({ userPrompt: "Summarise" });

    expect(
      ask.savedSessions().map(({ id, messages }) => ({ id, messages })),
    ).toEqual(
      expect.arrayContaining([
        { id: summarizing, messages: [] },
        {
          id: current,
          messages: [
            { role: "user", content: "Summarise" },
            { role: "assistant", content: "Sure" },
          ],
        },
      ]),
    );
  });

  test("drops the answer when the Ask window is gone", async () => {
    ask.windows.close("ask");
    answered("Lost");

    await expect(typeInAsk({ userPrompt: "Hi" })).resolves.toEqual({
      success: false,
      error: "Ask window is not available.",
    });

    expect(ask.savedSessions()[0]?.messages).toEqual([
      { role: "user", content: "Hi" },
    ]);
    expect(ask.sent()).toEqual([]);
  });
});

describe("an answer whose stream is cut at any byte", () => {
  test("an event split across two reads still reaches the answer and the saved message", async () => {
    const [hello, world, done] = answer("Hello", " world");
    if (hello === undefined || world === undefined || done === undefined)
      throw new Error("three events expected");
    ask.server.answerAgentWith({
      chunks: [hello, world.slice(0, 3), world.slice(3), done],
    });

    await typeInAsk({ userPrompt: "Say hello" });

    expect(ask.answerText()).toBe("Hello world");
    expect(ask.savedSessions()[0]?.messages.at(-1)).toEqual({
      role: "assistant",
      content: "Hello world",
    });
  });

  test("a Greek character whose two UTF-8 bytes land in two reads reaches the answer intact", async () => {
    const bytes = new TextEncoder().encode(answer("Γειά").join(""));
    const insideGamma = bytes.indexOf(0xce) + 1;
    ask.server.answerAgentWith({
      chunks: [bytes.slice(0, insideGamma), bytes.slice(insideGamma)],
    });

    await typeInAsk({ userPrompt: "Say hello in Greek" });

    expect(ask.answerText()).toBe("Γειά");
    expect(ask.savedSessions()[0]?.messages.at(-1)).toEqual({
      role: "assistant",
      content: "Γειά",
    });
  });
});

describe("screen capture", () => {
  test("is on at startup: a typed question goes with a screenshot of the screen", async () => {
    expect(ask.askService.getState().useScreenCapture).toBe(true);

    await typeInAsk({ userPrompt: "What is this?", useScreenCapture: true });

    expect(ask.screen.captures).toBe(1);
    const [message] = ask.firstSent().messages;
    expect(message?.content).toEqual([
      {
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data: SCREENSHOT },
      },
      { type: "text", text: expect.stringMatching(/\n\nWhat is this\?$/) },
    ]);
    expect(
      ask.windows.argsSentTo({ window: "ask", channel: "ask:screenshot" }),
    ).toEqual([
      [
        {
          turnId: ask.lastTurn().id,
          screenshot: { base64: SCREENSHOT, timestamp: expect.any(Number) },
        },
      ],
    ]);
  });

  test("shows the question as waiting before the screenshot is taken", async () => {
    const shot = Promise.withResolvers<ScreenshotResult>();
    ask.screen.result = shot.promise;

    const sending = typeInAsk({
      userPrompt: "What is this?",
      useScreenCapture: true,
    });
    await vi.waitFor(() => expect(ask.screen.captures).toBe(1));

    expect(ask.lastTurn()).toMatchObject({
      question: "What is this?",
      answer: { kind: "waiting" },
    });
    shot.resolve({ success: true, base64: SCREENSHOT });
    await sending;
  });

  test("an answer streamed into a thread of ten screenshots sends each screenshot once, not with every token", async () => {
    const screenshotBytes = 400_000;
    ask.screen.result = { success: true, base64: "A".repeat(screenshotBytes) };
    for (let question = 1; question <= 10; question++) {
      answered("An", " answer");
      await typeInAsk({
        userPrompt: `Question ${question}`,
        useScreenCapture: true,
      });
    }

    const tokenBroadcast = ask
      .states()
      .findLast(
        ({ thread }) =>
          thread.length === 10 && thread.at(-1)?.answer.kind === "streaming",
      );
    expect(serialize(tokenBroadcast).byteLength).toBeLessThan(
      screenshotBytes / 100,
    );
    expect(
      ask.windows.argsSentTo({ window: "ask", channel: "ask:screenshot" }),
    ).toHaveLength(10);
  });

  test("a typed question goes without one when capture is off in the Ask window", async () => {
    await typeInAsk({ userPrompt: "What is this?", useScreenCapture: false });

    expect(ask.screen.captures).toBe(0);
    expect(lastQuestion(ask.firstSent())).toEqual({
      text: "What is this?",
      images: 0,
    });
  });

  test('a summary question goes without one, unless it is "Assist me"', async () => {
    await ask.askService.askFromSummary({ userPrompt: "📝 Show summary" });
    expect(ask.screen.captures).toBe(0);

    await ask.askService.askFromSummary({ userPrompt: "Assist me" });
    expect(ask.screen.captures).toBe(1);
  });

  test("a failed capture sends the question without a screenshot", async () => {
    ask.screen.result = {
      success: false,
      error: "screen recording not allowed",
    };

    await typeInAsk({ userPrompt: "What is this?", useScreenCapture: true });

    expect(lastQuestion(ask.firstSent())).toEqual({
      text: "What is this?",
      images: 0,
    });
  });

  test('Cmd+Enter with the Ask input open asks "Assist me" about the screen, with the transcript', async () => {
    ask.listen.history = ["them: can you see my slide?"];

    await ask.askService.toggleAskWindow({ fromShortcut: true });

    expect(ask.screen.captures).toBe(1);
    expect(ask.firstSent().presetId).toBe("whisper");
    expect(lastQuestion(ask.firstSent())).toEqual({
      text: "<transcription>\nthem: can you see my slide?\n</transcription>\n\nAssist me",
      images: 1,
    });
  });

  test("Cmd+Enter sends no screenshot once capture is turned off", async () => {
    ask.askService.setUseScreenCapture({ useScreenCapture: false });

    await ask.askService.toggleAskWindow({ fromShortcut: true });

    expect(ask.screen.captures).toBe(0);
    expect(lastQuestion(ask.firstSent())).toEqual({
      text: "Assist me",
      images: 0,
    });
  });
});

describe("closing Ask", () => {
  test("keeps the screen capture setting, and empties the thread", async () => {
    ask.askService.setUseScreenCapture({ useScreenCapture: false });
    answered("Sunny");
    await typeInAsk({ userPrompt: "Weather?" });

    await ask.askService.closeAskWindow();

    expect(ask.lastState()).toEqual({
      thread: [],
      showTextInput: true,
      useScreenCapture: false,
    });
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);

    ask.windows.open("ask", { visible: true });
    await ask.askService.toggleAskWindow({ fromShortcut: true });
    expect(ask.screen.captures).toBe(0);
  });

  test("stops the answer being streamed", async () => {
    ask.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
    const sending = typeInAsk({ userPrompt: "Long answer please" });
    await vi.waitFor(() => expect(ask.answerText()).toBe("Half"));

    await ask.askService.closeAskWindow();
    await sending;

    expect(ask.lastState().thread).toEqual([]);
    expect(ask.savedSessions()[0]?.messages).toEqual([
      { role: "user", content: "Long answer please" },
      { role: "assistant", content: "Half" },
    ]);
  });

  test("when focus leaves the app, only an empty Ask window closes", async () => {
    answered("Kept");
    await typeInAsk({ userPrompt: "Hi" });

    ask.askService.closeIfEmpty();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);

    await ask.askService.closeAskWindow();
    ask.windows.open("ask", { visible: true });
    ask.askService.closeIfEmpty();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
  });
});

describe("the Ask button", () => {
  test("shows a hidden Ask window with its input", async () => {
    ask.windows.setVisibility({ window: "ask", visible: false });

    await ask.askService.toggleAskWindow();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);
    expect(ask.lastState()).toMatchObject({ showTextInput: true });
  });

  test("hides an empty Ask window", async () => {
    await ask.askService.toggleAskWindow();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
    expect(ask.states()).toEqual([]);
  });

  test("with an answer shown, shows or hides the input instead", async () => {
    answered("An answer");
    await typeInAsk({ userPrompt: "Hi" });
    expect(ask.lastState().showTextInput).toBe(false);

    await ask.askService.toggleAskWindow();
    expect(ask.lastState().showTextInput).toBe(true);
    expect(ask.answerText()).toBe("An answer");

    await ask.askService.toggleAskWindow();
    expect(ask.lastState().showTextInput).toBe(false);
    expect(ask.answerText()).toBe("An answer");
    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);
  });
});

describe("Cmd+Enter without the Ask input open", () => {
  test("shows a hidden Ask window with its input, and asks nothing", async () => {
    ask.windows.setVisibility({ window: "ask", visible: false });

    await ask.askService.toggleAskWindow({ fromShortcut: true });

    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);
    expect(ask.lastState()).toMatchObject({ thread: [], showTextInput: true });
    expect(ask.sent()).toEqual([]);
  });

  test("with an answer shown and the input hidden, shows the input instead of asking", async () => {
    answered("An answer");
    await typeInAsk({ userPrompt: "Hi" });

    await ask.askService.toggleAskWindow({ fromShortcut: true });

    expect(ask.lastState().showTextInput).toBe(true);
    expect(ask.lastState().thread).toHaveLength(1);
    expect(ask.sent()).toHaveLength(1);
  });
});

describe("what counts as an answer shown", () => {
  test("a question still waiting keeps the window open when focus leaves", async () => {
    ask.server.answerAgentWith({ chunks: [], end: "hold" });
    const sending = typeInAsk({ userPrompt: "Slow" });
    await vi.waitFor(() => expect(ask.sent()).toHaveLength(1));

    ask.askService.closeIfEmpty();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);
    ask.askService.interruptStream();
    await sending;
  });

  test("a failure before any text counts as empty: the button hides the window, and focus leaving closes it", async () => {
    ask.answerWith([errorEvent("upstream")]);
    await typeInAsk({ userPrompt: "Hi" });

    await ask.askService.toggleAskWindow();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);

    ask.windows.setVisibility({ window: "ask", visible: true });
    ask.askService.closeIfEmpty();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
    expect(ask.lastState().thread).toEqual([]);
  });

  test("an answer stopped before any text counts as empty", async () => {
    ask.server.answerAgentWith({ chunks: [], end: "hold" });
    const sending = typeInAsk({ userPrompt: "Stop me" });
    await vi.waitFor(() => expect(ask.sent()).toHaveLength(1));
    ask.askService.interruptStream();
    await sending;

    await ask.askService.toggleAskWindow();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
  });
});

describe("interrupting", () => {
  test("stops the stream, shows the input, and keeps the part already answered", async () => {
    ask.server.answerAgentWith({
      chunks: [textEvent("Hel"), textEvent("lo")],
      end: "hold",
    });
    const sending = typeInAsk({ userPrompt: "Tell me a story" });
    await vi.waitFor(() => expect(ask.answerText()).toBe("Hello"));

    ask.askService.interruptStream();

    await expect(sending).resolves.toEqual({ success: true });
    expect(ask.lastState().showTextInput).toBe(true);
    expect(ask.lastTurn().answer).toEqual({
      kind: "interrupted",
      text: "Hello",
      citations: [],
    });
    expect(ask.savedSessions()[0]?.messages).toEqual([
      { role: "user", content: "Tell me a story" },
      { role: "assistant", content: "Hello" },
    ]);
  });

  test("with nothing asked, sends the window nothing", () => {
    ask.askService.interruptStream();

    expect(ask.states()).toEqual([]);
  });

  test("after a finished answer, gives the input back and leaves the answer as it is", async () => {
    answered("Done");
    await typeInAsk({ userPrompt: "Hi" });

    ask.askService.interruptStream();

    expect(ask.lastState().showTextInput).toBe(true);
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Done",
      citations: [],
    });
  });
});

describe("a question clicked in the summary", () => {
  test.each([
    {
      prompt: "✨ What should I say next?",
      preset: "meeting",
      profile: "meeting_next",
    },
    {
      prompt: "❗❗ Objection: too expensive",
      preset: "sales",
      profile: "sales_objection",
    },
    {
      prompt: "✉️ Draft a follow-up email",
      preset: "recruiting",
      profile: "recruiting_email",
    },
    {
      prompt: "Please give me a summary of this discussion",
      preset: "sales",
      profile: "sales_summary",
    },
    {
      prompt: "🔎 Root Cause: login fails",
      preset: "customer-support",
      profile: "customer_support_root_cause",
    },
    {
      prompt: "❓ Clarify the deadline",
      preset: "school",
      profile: "school_question",
    },
    {
      prompt: "📘 Define API",
      preset: "unknown-preset",
      profile: "meeting_define",
    },
    { prompt: "Random text input", preset: "meeting", profile: "whisper" },
    {
      prompt: "📈 Sales Follow-Up: pricing tiers",
      preset: "sales",
      profile: "sales_followup",
    },
    {
      prompt: "❗❗Gap: no team lead experience",
      preset: "recruiting",
      profile: "recruiting_gap",
    },
    {
      prompt: "👆 Suggested Question: why this role?",
      preset: "recruiting",
      profile: "recruiting_suggested_question",
    },
    {
      prompt: "🔍 Troubleshooting Step: clear the cache",
      preset: "customer-support",
      profile: "customer_support_troubleshooting",
    },
    {
      prompt: "📚 Study Question: what is entropy?",
      preset: "school",
      profile: "school_followup",
    },
    {
      prompt: "❓ Who owns the launch?",
      preset: "meeting",
      profile: "meeting_question",
    },
    { prompt: "📘 Define OKR", preset: "school", profile: "school_define" },
  ])(
    '"$prompt" under the $preset preset asks for $profile',
    async ({ prompt, preset, profile }) => {
      ask.listen.presetId = preset;

      await ask.askService.askFromSummary({ userPrompt: prompt });

      expect(ask.firstSent().presetId).toBe(profile);
    },
  );

  test("an action goes with the transcript and the role", async () => {
    ask.listen.presetId = "sales";
    ask.listen.roleText =
      "You are a sales assistant helping sell CRM software.";
    ask.listen.history = ["me: hi", "them: hello"];

    await ask.askService.askFromSummary({
      userPrompt: "✨ What should I say next?",
    });

    expect(ask.firstSent()).toMatchObject({
      presetId: "sales_next",
      role: "You are a sales assistant helping sell CRM software.",
    });
    expect(lastQuestion(ask.firstSent()).text).toBe(
      "<transcription>\nme: hi\nthem: hello\n</transcription>\n\n✨ What should I say next?",
    );
  });

  test("a definition goes without the transcript and without the role", async () => {
    ask.listen.presetId = "sales";
    ask.listen.roleText = "You are a sales assistant.";
    ask.listen.history = ["me: we use an API"];

    await ask.askService.askFromSummary({ userPrompt: "📘 Define API" });

    expect(ask.firstSent()).toMatchObject({
      presetId: "sales_define",
      role: null,
    });
    expect(lastQuestion(ask.firstSent()).text).toBe("📘 Define API");
  });

  test.each(["🗒️ Recap meeting so far", "📝 Show summary"])(
    '"%s" goes with the transcript, without the role',
    async (prompt) => {
      ask.listen.presetId = "recruiting";
      ask.listen.roleText = "You are a recruiting assistant.";
      ask.listen.history = ["me: candidate looks great"];

      await ask.askService.askFromSummary({ userPrompt: prompt });

      expect(ask.firstSent().role).toBeNull();
      expect(lastQuestion(ask.firstSent()).text).toBe(
        `<transcription>\nme: candidate looks great\n</transcription>\n\n${prompt}`,
      );
    },
  );

  test("with no role set, sends none", async () => {
    ask.listen.presetId = "sales";

    await ask.askService.askFromSummary({
      userPrompt: "✨ What should I say next?",
    });

    expect(ask.firstSent().role).toBeNull();
  });
});
