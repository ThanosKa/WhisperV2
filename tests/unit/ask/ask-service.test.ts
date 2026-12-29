import { serialize } from "node:v8";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { DefaultPresetId } from "@/main/presets/default-presets";
import type { AiModelId } from "@/shared/agent-contract";
import {
  answer,
  errorEvent,
  textEvent,
  toolCallEvent,
} from "@/tests/support/agent-events";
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
      thinking: "",
      thinkingMs: null,
      steps: [],
      citations: [],
      activity: null,
    });
    expect(ask.lastState().thread).toEqual([
      {
        id: expect.any(Number),
        question: "✨ what is the main topic of this meeting? And more.",
        answer: {
          kind: "done",
          text: "Hello world",
          thinking: "",
          thinkingMs: null,
          steps: [],
          citations: [],
        },
        summarizedBefore: false,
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
      ask: { model: "claude-sonnet-5-6", effort: "high" },
    };

    await typeInAsk({ userPrompt: "Hi" });

    expect(ask.firstSent()).toMatchObject({
      kind: "ask",
      promptVersion: "ask-v2",
      model: "claude-sonnet-5-6",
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
    ask.preset.id = "sales";
    ask.listen.history = ["me: some context"];

    await typeInAsk({ userPrompt: "✨ What should I say next?" });

    expect(ask.firstSent()).toMatchObject({ presetId: "whisper", role: null });
    expect(lastQuestion(ask.firstSent()).text).toBe(
      "<transcription>\nme: some context\n</transcription>\n\n✨ What should I say next?",
    );
  });

  test("carries what the user wrote about themselves, without the Preset's own text", async () => {
    ask.preset.id = "sales";
    ask.preset.personalization = "I sell cheese in Chania.";

    await typeInAsk({ userPrompt: "Write a short intro" });

    expect(ask.firstSent()).toMatchObject({
      presetId: "whisper",
      role: expect.stringMatching(
        /^The user wrote this about themselves.*I sell cheese in Chania\.$/s,
      ),
    });
    expect(ask.firstSent().role).not.toContain("sales assistant");
  });

  test("joins the open Listen session instead of starting one", async () => {
    const listenSession = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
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
    const shot = Promise.withResolvers<string | null>();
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
    shot.resolve(SCREENSHOT);
    await sending;
  });

  test("an answer streamed into a thread of ten screenshots sends each screenshot once, not with every token", async () => {
    const screenshotBytes = 400_000;
    ask.screen.result = "A".repeat(screenshotBytes);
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
    ask.screen.result = null;

    await typeInAsk({ userPrompt: "What is this?", useScreenCapture: true });

    expect(lastQuestion(ask.firstSent())).toEqual({
      text: "What is this?",
      images: 0,
    });
  });

  test('Cmd+Enter with the Ask input open asks "Assist me" about the screen, with the transcript', async () => {
    ask.listen.history = ["them: can you see my slide?"];

    await ask.askService.nextStep();

    expect(ask.screen.captures).toBe(1);
    expect(ask.firstSent().presetId).toBe("whisper");
    expect(lastQuestion(ask.firstSent())).toEqual({
      text: "<transcription>\nthem: can you see my slide?\n</transcription>\n\nAssist me",
      images: 1,
    });
  });

  test("Cmd+Enter sends no screenshot once capture is turned off", async () => {
    ask.askService.setUseScreenCapture({ useScreenCapture: false });

    await ask.askService.nextStep();

    expect(ask.screen.captures).toBe(0);
    expect(lastQuestion(ask.firstSent())).toEqual({
      text: "Assist me",
      images: 0,
    });
  });
});

describe("closing Ask", () => {
  test("only hides the window: the chat and the screen capture setting stay", async () => {
    ask.askService.setUseScreenCapture({ useScreenCapture: false });
    answered("Sunny");
    await typeInAsk({ userPrompt: "Weather?" });

    ask.askService.close();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
    expect(ask.answerText()).toBe("Sunny");

    ask.windows.open("ask", { visible: true });
    await ask.askService.nextStep();
    expect(ask.screen.captures).toBe(0);
  });

  test("leaves an answer still streaming to go on", async () => {
    ask.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
    const sending = typeInAsk({ userPrompt: "Long answer please" });
    await vi.waitFor(() => expect(ask.answerText()).toBe("Half"));

    ask.askService.close();

    expect(ask.lastTurn().answer.kind).toBe("streaming");
    ask.askService.interruptStream();
    await sending;
  });

  test("when focus leaves the app, only an empty Ask window closes", async () => {
    answered("Kept");
    await typeInAsk({ userPrompt: "Hi" });

    ask.askService.closeIfEmpty();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);

    ask.askService.newChat();
    ask.askService.closeIfEmpty();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
  });
});

describe("the model of an Ask chat", () => {
  const typed = (userPrompt: string) =>
    ask.askService.askFromAskWindow({ userPrompt, useScreenCapture: false });
  const chooseForAsk = (model: AiModelId) =>
    ask.aiSettings.set({
      ask: { model, effort: "medium" },
      listen: { model: "claude-haiku-5-5", effort: "medium" },
    });

  test("choosing another one keeps the chat, and the next question sends all of it to that model", async () => {
    ask.answerWith(answer("The first answer"));
    await typed("One");
    const first = ask.lastSent();
    const { chat, thread } = ask.lastState();
    await chooseForAsk("claude-sonnet-5-6");

    ask.askService.useModel({ model: "claude-sonnet-5-6" });
    expect(ask.lastState().thread).toEqual(thread);
    expect(ask.lastState().chat).toMatchObject({
      id: chat?.id,
      ai: { model: "claude-sonnet-5-6", effort: "medium" },
    });

    await typed("Two");
    const { model, messages, ...rest } = ask.lastSent();
    const { model: firstModel, messages: firstMessages, ...firstRest } = first;
    expect(model).toBe("claude-sonnet-5-6");
    expect(firstModel).not.toBe(model);
    expect(rest).toEqual(firstRest);
    expect(messages).toHaveLength(3);
    expect(messages.slice(0, 1)).toEqual(firstMessages);
    expect(ask.lastState().thread).toHaveLength(2);
    expect(ask.savedSessions()).toHaveLength(1);
  });

  test("an answer on its way ends with the model it started with, tool rounds included", async () => {
    await typed("One");
    const before = ask.lastSent().model;
    ask.answerWith([
      toolCallEvent({
        calls: [
          {
            id: "toolu_1",
            name: "search_conversations",
            input: { query: "graviera" },
          },
        ],
      }),
    ]);
    const { askChats } = ask.repositories;
    const append = askChats.append;
    vi.spyOn(askChats, "append").mockImplementation((entry) => {
      append(entry);
      if (entry.message.role === "assistant")
        ask.askService.useModel({ model: "claude-sonnet-5-6" });
    });
    await typed("Two");

    expect(ask.sent().map(({ model }) => model)).toEqual([
      before,
      before,
      before,
    ]);
    expect(ask.lastState().chat?.ai.model).toBe("claude-sonnet-5-6");

    await typed("Three");
    expect(ask.lastSent().model).toBe("claude-sonnet-5-6");
  });

  test("the saved model changing on its own leaves the chat, with its model", async () => {
    await typed("One");
    const { chat } = ask.lastState();

    await chooseForAsk("claude-sonnet-5-6");
    await typed("Two");

    expect(ask.lastSent().model).toBe(chat?.ai.model);
    expect(ask.lastState().thread).toHaveLength(2);
  });

  test("with no chat open, choosing one shows nothing new", () => {
    ask.askService.useModel({ model: "claude-haiku-5-5" });
    expect(ask.states()).toEqual([]);
  });
});

describe("the Ask button", () => {
  test("shows a hidden Ask window", () => {
    ask.windows.setVisibility({ window: "ask", visible: false });

    ask.askService.toggle();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);
  });

  test("hides an empty Ask window", () => {
    ask.askService.toggle();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
    expect(ask.states()).toEqual([]);
  });

  test("hides a window with an answer, and brings the same chat back", async () => {
    answered("An answer");
    await typeInAsk({ userPrompt: "Hi" });

    ask.askService.toggle();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);

    ask.askService.toggle();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);
    expect(ask.lastState().thread).toHaveLength(1);
    expect(ask.answerText()).toBe("An answer");
  });
});

describe("Cmd+Enter outside the Ask input", () => {
  test("shows a hidden Ask window, and asks nothing", async () => {
    ask.windows.setVisibility({ window: "ask", visible: false });

    await ask.askService.nextStep();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);
    expect(ask.sent()).toEqual([]);
  });

  test("does nothing while an answer is on its way", async () => {
    ask.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
    const sending = typeInAsk({ userPrompt: "Hi" });
    await vi.waitFor(() => expect(ask.answerText()).toBe("Half"));

    await ask.askService.nextStep();

    expect(ask.sent()).toHaveLength(1);
    expect(ask.answerText()).toBe("Half");
    ask.askService.interruptStream();
    await sending;
  });

  test("after an answer, asks for the next step in the same chat", async () => {
    answered("An answer");
    await typeInAsk({ userPrompt: "Hi" });
    answered("Next, do this");

    await ask.askService.nextStep();

    expect(ask.sent()).toHaveLength(2);
    expect(ask.lastState().thread).toHaveLength(2);
    expect(ask.answerText()).toBe("Next, do this");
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

    ask.askService.toggle();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);

    ask.windows.setVisibility({ window: "ask", visible: true });
    ask.askService.closeIfEmpty();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
  });

  test("an answer stopped before any text counts as empty", async () => {
    ask.server.answerAgentWith({ chunks: [], end: "hold" });
    const sending = typeInAsk({ userPrompt: "Stop me" });
    await vi.waitFor(() => expect(ask.sent()).toHaveLength(1));
    ask.askService.interruptStream();
    await sending;

    ask.askService.toggle();

    expect(ask.windows.isVisible({ window: "ask" })).toBe(false);
  });
});

describe("interrupting", () => {
  test("with the next question, the stopped answer is saved before that question", async () => {
    ask.server.answerAgentWith({
      chunks: [textEvent("Partial answer")],
      end: "hold",
    });
    const first = typeInAsk({ userPrompt: "First?" });
    await vi.waitFor(() => expect(ask.answerText()).toBe("Partial answer"));

    answered("Full answer");
    await typeInAsk({ userPrompt: "Second?" });
    await first;

    expect(ask.savedSessions()).toMatchObject([
      {
        messages: [
          { role: "user", content: "First?" },
          { role: "assistant", content: "Partial answer" },
          { role: "user", content: "Second?" },
          { role: "assistant", content: "Full answer" },
        ],
      },
    ]);
  });

  test("stops the stream, and keeps the part already answered", async () => {
    ask.server.answerAgentWith({
      chunks: [textEvent("Hel"), textEvent("lo")],
      end: "hold",
    });
    const sending = typeInAsk({ userPrompt: "Tell me a story" });
    await vi.waitFor(() => expect(ask.answerText()).toBe("Hello"));

    ask.askService.interruptStream();

    await expect(sending).resolves.toEqual({ success: true });
    expect(ask.lastTurn().answer).toEqual({
      kind: "interrupted",
      text: "Hello",
      thinking: "",
      thinkingMs: null,
      steps: [],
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

  test("after a finished answer, leaves the answer as it is", async () => {
    answered("Done");
    await typeInAsk({ userPrompt: "Hi" });

    ask.askService.interruptStream();
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Done",
      thinking: "",
      thinkingMs: null,
      steps: [],
      citations: [],
    });
  });
});

describe("a question clicked in the summary", () => {
  test.each<{ prompt: string; preset: DefaultPresetId; profile: string }>([
    {
      prompt: "✨ What should I say next?",
      preset: "meetings",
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
      preset: "meetings",
      profile: "meeting_define",
    },
    { prompt: "Random text input", preset: "meetings", profile: "whisper" },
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
      preset: "meetings",
      profile: "meeting_question",
    },
    { prompt: "📘 Define OKR", preset: "school", profile: "school_define" },
  ])(
    '"$prompt" under the $preset preset asks for $profile',
    async ({ prompt, preset, profile }) => {
      ask.preset.id = preset;

      await ask.askService.askFromSummary({ userPrompt: prompt });

      expect(ask.firstSent().presetId).toBe(profile);
    },
  );

  test.each([
    { next: "recruiting", profile: "recruiting_question" },
    { next: "meetings", profile: "meeting_question" },
    { next: "school", profile: "school_question" },
    { next: "customer-support", profile: "customer_support_question" },
  ] as const)(
    "a chat opened from an objection goes on as a question under $next, which has no objections",
    async ({ next, profile }) => {
      ask.preset.id = "sales";
      ask.answerWith(answer("Offer a pilot."));
      await ask.askService.askFromSummary({
        userPrompt: "❗❗ Objection: too expensive",
      });

      ask.preset.id = next;
      ask.preset.personalization = "Reply in one line.";
      await ask.askService.askFromAskWindow({
        userPrompt: "And if they still say no?",
        useScreenCapture: false,
      });

      expect(ask.firstSent().presetId).toBe("sales_objection");
      expect(ask.lastSent()).toMatchObject({
        conversationId: ask.firstSent().conversationId,
        presetId: profile,
        role: expect.stringContaining("Reply in one line."),
      });
    },
  );

  test("a chat whose first click had no profile stays without a Preset", async () => {
    ask.preset.id = "recruiting";
    ask.answerWith(answer("Offer a pilot."));
    await ask.askService.askFromSummary({
      userPrompt: "❗❗ Objection: too expensive",
    });

    await ask.askService.askFromAskWindow({
      userPrompt: "And if they still say no?",
      useScreenCapture: false,
    });

    expect(ask.sent()).toMatchObject([
      { presetId: "whisper", role: null },
      { presetId: "whisper", role: null },
    ]);
  });

  test("an action goes with the transcript and the role", async () => {
    ask.preset.id = "sales";
    ask.preset.personalization = "We sell CRM software.";
    ask.listen.history = ["me: hi", "them: hello"];

    await ask.askService.askFromSummary({
      userPrompt: "✨ What should I say next?",
    });

    expect(ask.firstSent()).toMatchObject({
      presetId: "sales_next",
      role: expect.stringMatching(/sales assistant.* We sell CRM software\.$/s),
    });
    expect(lastQuestion(ask.firstSent()).text).toBe(
      "<transcription>\nme: hi\nthem: hello\n</transcription>\n\n✨ What should I say next?",
    );
  });

  test("a definition goes without the transcript and without the role", async () => {
    ask.preset.id = "sales";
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
      ask.preset.id = "recruiting";
      ask.listen.history = ["me: candidate looks great"];

      await ask.askService.askFromSummary({ userPrompt: prompt });

      expect(ask.firstSent().role).toBeNull();
      expect(lastQuestion(ask.firstSent()).text).toBe(
        `<transcription>\nme: candidate looks great\n</transcription>\n\n${prompt}`,
      );
    },
  );
});
