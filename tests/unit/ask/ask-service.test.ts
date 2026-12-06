import { serialize } from "node:v8";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ScreenshotResult } from "@/main/ask/screen-capture";
import { token } from "@/tests/support/fake-llm";
import { SCREENSHOT, createAskSetup } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
});

afterEach(() => ask.close());

const answered = (...pieces: string[]) =>
  ask.llm.answer({ events: [...pieces.map(token), "[DONE]"] });

const typeInAsk = ({
  userPrompt,
  useScreenCapture = false,
}: {
  userPrompt: string;
  useScreenCapture?: boolean;
}) =>
  ask.askService.askFromAskWindow({
    userPrompt,
    useScreenCapture,
    webSearchEnabled: false,
  });

const firstPayload = () => {
  const [payload] = ask.llm.payloads;
  if (!payload) throw new Error("nothing was sent to the llm");
  return payload;
};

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
      searching: false,
      searchQueries: [],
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

    expect(firstPayload().userContent).toBe("Help me");
    expect(ask.savedSessions()).toEqual([
      expect.objectContaining({ title: expect.stringMatching(/^Session @ /) }),
    ]);
  });

  test("uses the generic whisper profile, with the transcript and without the role", async () => {
    ask.listen.presetId = "sales";
    ask.listen.roleText = "You are a sales assistant.";
    ask.listen.history = ["me: some context"];

    await typeInAsk({ userPrompt: "✨ What should I say next?" });

    expect(firstPayload()).toEqual({
      profile: "whisper",
      userContent: "✨ What should I say next?",
      context: { transcript: "me: some context", previousItems: [] },
    });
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

  test("tells every window the quota the answer reports", async () => {
    ask.llm.answer({
      events: ["[DONE]"],
      headers: {
        "x-ratelimit-limit": "50",
        "x-ratelimit-used": "7",
        "x-ratelimit-remaining": "43",
      },
    });

    await typeInAsk({ userPrompt: "Hi" });

    expect(
      ask.windows.argsSentTo({ window: "header", channel: "quota:update" }),
    ).toEqual([[{ limit: 50, used: 7, remaining: 43 }]]);
  });

  test("an answer without the quota headers tells no window a quota of zero", async () => {
    ask.llm.answer({ events: ["[DONE]"], headers: {} });

    await typeInAsk({ userPrompt: "Hi" });

    expect(
      ask.windows.argsSentTo({ window: "header", channel: "quota:update" }),
    ).toEqual([]);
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
  });
});

describe("an answer whose stream is cut at any byte", () => {
  const event = (content: string) => `data: ${token(content)}\n\n`;

  test("a data: line split across two reads still reaches the answer and the saved message", async () => {
    const second = event(" world");
    ask.llm.answerChunks({
      chunks: [
        event("Hello"),
        second.slice(0, 3),
        second.slice(3),
        "data: [DONE]\n\n",
      ],
    });

    await typeInAsk({ userPrompt: "Say hello" });

    expect(ask.answerText()).toBe("Hello world");
    expect(ask.savedSessions()[0]?.messages.at(-1)).toEqual({
      role: "assistant",
      content: "Hello world",
    });
  });

  test("a JSON event split inside its payload still reaches the answer", async () => {
    const whole = event("Hello world");
    const insideJson = whole.indexOf("delta") + 2;
    ask.llm.answerChunks({
      chunks: [
        whole.slice(0, insideJson),
        whole.slice(insideJson),
        "data: [DONE]\n\n",
      ],
    });

    await typeInAsk({ userPrompt: "Say hello" });

    expect(ask.answerText()).toBe("Hello world");
  });

  test("a Greek character whose two UTF-8 bytes land in two reads reaches the answer intact", async () => {
    const bytes = new TextEncoder().encode(`${event("Γειά")}data: [DONE]\n\n`);
    const insideGamma = bytes.indexOf(0xce) + 1;
    ask.llm.answerChunks({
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
    expect(firstPayload().userContent).toEqual([
      { type: "text", text: "What is this?" },
      {
        type: "image_url",
        image_url: { url: `data:image/jpeg;base64,${SCREENSHOT}` },
      },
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
    expect(firstPayload().userContent).toBe("What is this?");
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

    expect(firstPayload().userContent).toBe("What is this?");
  });

  test('Cmd+Enter with the Ask input open asks "Assist me" about the screen, with the transcript', async () => {
    ask.listen.history = ["them: can you see my slide?"];

    await ask.askService.toggleAskWindow({ fromShortcut: true });

    expect(ask.screen.captures).toBe(1);
    expect(firstPayload()).toMatchObject({
      profile: "whisper",
      context: { transcript: "them: can you see my slide?" },
    });
  });

  test("Cmd+Enter sends no screenshot once capture is turned off", async () => {
    ask.askService.setUseScreenCapture({ useScreenCapture: false });

    await ask.askService.toggleAskWindow({ fromShortcut: true });

    expect(ask.screen.captures).toBe(0);
    expect(firstPayload().userContent).toBe("Assist me");
  });
});

describe("closing Ask", () => {
  test("keeps the screen capture setting, and empties the thread", async () => {
    ask.askService.setUseScreenCapture({ useScreenCapture: false });
    ask.llm.answer({
      events: [
        '{"status":"searching","query":"weather"}',
        '{"citations":[{"url":"https://a.com"}]}',
        "[DONE]",
      ],
    });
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
    ask.llm.holdOpen({ events: [token("Half")] });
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

describe("interrupting", () => {
  test("stops the stream, shows the input, and keeps the part already answered", async () => {
    ask.llm.holdOpen({ events: [token("Hel"), token("lo")] });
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
});

describe("a failed request", () => {
  test("with a screenshot, is asked again as text only", async () => {
    ask.llm.fail({ error: new Error("LLM stream API error: 400 Bad Request") });
    answered("From the text");

    await expect(
      typeInAsk({
        userPrompt: "What is on my screen?",
        useScreenCapture: true,
      }),
    ).resolves.toEqual({ success: true });

    expect(ask.llm.payloads).toHaveLength(2);
    expect(ask.llm.payloads[1]).toEqual({
      profile: "whisper",
      userContent: "What is on my screen?",
      context: {
        transcript: "No conversation history available.",
        previousItems: [],
      },
    });
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "From the text",
      citations: [],
    });
  });

  test("a suggested search retried as text only asks the same question, still with web search", async () => {
    ask.llm.fail({ error: new Error("LLM stream API error: 400 Bad Request") });
    answered("From the text");

    await ask.askService.askFromAskWindow({
      userPrompt: "🌐 Search: Q3 revenue|Q3 revenue 2026",
      useScreenCapture: true,
      webSearchEnabled: false,
    });

    const [first, retry] = ask.llm.payloads;
    expect(first).toMatchObject({
      forceSearch: true,
      userContent: [
        { type: "text", text: "Q3 revenue 2026" },
        expect.anything(),
      ],
    });
    expect(retry).toEqual({ ...first, userContent: "Q3 revenue 2026" });
  });

  test("without a screenshot, shows the error in the Ask window and gives the input back", async () => {
    ask.llm.fail({
      error: new Error("LLM stream API error: 500 Internal Server Error"),
    });

    await expect(typeInAsk({ userPrompt: "Hi" })).resolves.toEqual({
      success: false,
      error: "LLM stream API error: 500 Internal Server Error",
    });

    expect(ask.llm.payloads).toHaveLength(1);
    expect(ask.lastTurn().answer).toEqual({
      kind: "failed",
      text: "",
      citations: [],
      error: "LLM stream API error: 500 Internal Server Error",
    });
    expect(ask.lastState().showTextInput).toBe(true);
  });

  test("that breaks off mid-answer keeps the text and sources already shown, adds the failure, and gives the input back", async () => {
    ask.llm.breakOff({
      events: [
        token("Hel"),
        '{"citations":[{"url":"https://a.com","title":"A"}]}',
        token("lo"),
      ],
      error: new Error("terminated"),
    });

    await typeInAsk({ userPrompt: "Hi" });

    expect(ask.lastTurn().answer).toEqual({
      kind: "failed",
      text: "Hello",
      citations: [{ url: "https://a.com", title: "A" }],
      error: "terminated",
    });
    expect(ask.lastState().showTextInput).toBe(true);
    expect(ask.savedSessions()[0]?.messages.at(-1)).toEqual({
      role: "assistant",
      content: "Hello",
    });

    await ask.askService.toggleAskWindow();
    expect(ask.windows.isVisible({ window: "ask" })).toBe(true);
    expect(ask.lastState().showTextInput).toBe(false);
  });

  test("over the quota, the failed answer carries the 429 the Ask window names", async () => {
    ask.llm.fail({
      error: new Error("LLM stream API error: 429 Daily limit reached"),
    });

    await typeInAsk({ userPrompt: "Hi" });

    expect(ask.failures()).toEqual([
      "LLM stream API error: 429 Daily limit reached",
    ]);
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

      expect(firstPayload().profile).toBe(profile);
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

    expect(firstPayload()).toEqual({
      profile: "sales_next",
      userContent: "✨ What should I say next?",
      role: "You are a sales assistant helping sell CRM software.",
      context: { transcript: "me: hi\nthem: hello", previousItems: [] },
    });
  });

  test("a definition goes without the transcript and without the role", async () => {
    ask.listen.presetId = "sales";
    ask.listen.roleText = "You are a sales assistant.";
    ask.listen.history = ["me: we use an API"];

    await ask.askService.askFromSummary({ userPrompt: "📘 Define API" });

    expect(firstPayload()).toEqual({
      profile: "sales_define",
      userContent: "📘 Define API",
      context: null,
    });
  });

  test.each(["🗒️ Recap meeting so far", "📝 Show summary"])(
    '"%s" goes with the transcript, without the role',
    async (prompt) => {
      ask.listen.presetId = "recruiting";
      ask.listen.roleText = "You are a recruiting assistant.";
      ask.listen.history = ["me: candidate looks great"];

      await ask.askService.askFromSummary({ userPrompt: prompt });

      expect(firstPayload()).not.toHaveProperty("role");
      expect(firstPayload().context).toEqual({
        transcript: "me: candidate looks great",
        previousItems: [],
      });
    },
  );

  test("with no role set, sends none", async () => {
    ask.listen.presetId = "sales";

    await ask.askService.askFromSummary({
      userPrompt: "✨ What should I say next?",
    });

    expect(firstPayload()).not.toHaveProperty("role");
  });
});
