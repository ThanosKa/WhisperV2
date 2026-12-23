import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { COMPACT_AT_TOKENS } from "@/main/ask/ask-loop";
import type { AgentErrorCode, Effort } from "@/shared/agent-contract";
import {
  COMPACTION_BLOCK,
  CREDITS,
  SERVER_MESSAGES,
  answer,
  compacted,
  doneEvent,
  errorEvent,
  serverToolEvent,
  textEvent,
  thinkingDeltaEvent,
  thinkingEvent,
  toolCallEvent,
} from "@/tests/support/agent-events";
import type { CurrentUser } from "@/main/auth/current-user";
import { AskChatIdSchema, type AskState } from "@/shared/ask-thread";
import { ann, createAskSetup, lastQuestion } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
});

afterEach(() => ask.close());

const typeInAsk = (userPrompt: string) =>
  ask.askService.askFromAskWindow({ userPrompt, useScreenCapture: false });

const shownBalances = () =>
  ask.windows
    .argsSentTo({ window: "header", channel: "credits:changed" })
    .map(([credits]) => credits?.balance ?? null);

const answers = () => ask.states().map(({ thread }) => thread.at(-1)?.answer);

const storedChat = () =>
  ask.repositories.askChats.messages(
    AskChatIdSchema.parse(ask.firstSent().conversationId),
  );

const usedOf = ({ chat }: AskState): number =>
  chat === null ? 0 : chat.context.tokens / chat.context.limit;

const longAnswer = (chars: number) => answer("x".repeat(chars));

describe("an Ask chat", () => {
  test("sends every earlier question and answer with the next question, in one chat", async () => {
    ask.answerWith(answer("Paris."));
    await typeInAsk("Capital of France?");
    ask.answerWith(answer("About two million."));
    await typeInAsk("How many people live there?");

    const [first, second] = ask.sent();
    expect(second?.conversationId).toBe(first?.conversationId);
    expect(
      second?.messages.map(({ role, content }) => ({
        role,
        content:
          typeof content === "string"
            ? content
            : content.map(({ type }) => type),
      })),
    ).toEqual([
      { role: "user", content: ["text"] },
      { role: "assistant", content: ["text"] },
      { role: "user", content: ["text"] },
    ]);
    expect(second?.messages[1]).toEqual({
      role: "assistant",
      content: [{ type: "text", text: "Paris." }],
    });
    expect(lastQuestion(ask.lastSent()).text).toBe(
      "How many people live there?",
    );
    expect(ask.lastState().thread.map(({ answer }) => answer)).toEqual([
      {
        kind: "done",
        text: "Paris.",
        thinking: "",
        thinkingMs: null,
        steps: [],
        citations: [],
      },
      {
        kind: "done",
        text: "About two million.",
        thinking: "",
        thinkingMs: null,
        steps: [],
        citations: [],
      },
    ]);
  });

  test("a new chat starts over: a new conversation id and no earlier messages", async () => {
    await typeInAsk("First chat");

    ask.askService.newChat();
    await typeInAsk("Second chat");

    const [first, second] = ask.sent();
    expect(second?.conversationId).not.toBe(first?.conversationId);
    expect(second?.messages).toHaveLength(1);
    expect(ask.lastState().thread).toHaveLength(1);
  });

  test("closing Ask keeps the chat: the next question goes on with it", async () => {
    await typeInAsk("First chat");

    ask.askService.close();
    await typeInAsk("Second chat");

    expect(ask.lastSent().messages).toHaveLength(2);
  });

  test("resends the code container the server last named", async () => {
    ask.answerWith([
      doneEvent({
        assistantContent: [{ type: "text", text: "Ran it." }],
        containerId: "container-1",
      }),
    ]);
    await typeInAsk("Run some code");
    await typeInAsk("Again");

    expect(ask.sent().map(({ containerId }) => containerId)).toEqual([
      null,
      "container-1",
    ]);
  });

  test("keeps the model it started with, and reads the settings once", async () => {
    await typeInAsk("One");
    ask.server.aiSettings = {
      ...ask.server.aiSettings,
      ask: { model: "claude-haiku-5-5", effort: "low" },
    };
    await typeInAsk("Two");

    expect(ask.sent().map(({ model, effort }) => ({ model, effort }))).toEqual([
      { model: "claude-opus-5-6", effort: "medium" },
      { model: "claude-opus-5-6", effort: "medium" },
    ]);
    expect(
      ask.server.requests.filter((r) => r === "GET /api/settings/ai"),
    ).toHaveLength(1);
  });

  test("a new effort goes with the next question, stays on it in later requests, and the chat's first effort never changes", async () => {
    const chooseEffort = (effort: Effort) =>
      ask.aiSettings.set({
        ask: { model: "claude-opus-5-6", effort },
        listen: { model: "claude-haiku-5-5", effort: "low" },
      });
    await typeInAsk("One");
    await chooseEffort("high");
    await typeInAsk("Two");
    await typeInAsk("Three");
    await chooseEffort("medium");
    await typeInAsk("Four");

    expect(ask.sent().map(({ effort }) => effort)).toEqual([
      "medium",
      "medium",
      "medium",
      "medium",
    ]);
    expect(
      ask
        .lastSent()
        .messages.filter(({ role }) => role === "user")
        .map((message) => ("effort" in message ? message.effort : null)),
    ).toEqual([null, "high", null, "medium"]);
    expect(ask.lastState().chat?.ai).toEqual({
      model: "claude-opus-5-6",
      effort: "medium",
    });
  });

  test("Ask shows the chat's own model and effort, and none once a new chat starts", async () => {
    await typeInAsk("One");
    ask.server.aiSettings = {
      ...ask.server.aiSettings,
      ask: { model: "claude-haiku-5-5", effort: "low" },
    };
    await typeInAsk("Two");

    expect(ask.lastState().chat?.ai).toEqual({
      model: "claude-opus-5-6",
      effort: "medium",
    });

    ask.askService.newChat();

    expect(ask.lastState().chat).toBeNull();
  });

  test("a paused answer is asked to go on, and shows as one answer", async () => {
    ask.answerWith([
      textEvent("Part one."),
      doneEvent({
        assistantContent: [{ type: "text", text: "Part one." }],
        stopReason: "pause_turn",
      }),
    ]);
    ask.answerWith(answer("Part two."));

    await typeInAsk("A long search");

    expect(ask.sent()).toHaveLength(2);
    expect(ask.lastSent().messages.at(-1)).toEqual({
      role: "assistant",
      content: [{ type: "text", text: "Part one." }],
    });
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Part one.\n\nPart two.",
      thinking: "",
      thinkingMs: null,
      steps: [],
      citations: [],
    });
  });
});

test("a paused answer with nothing in it stops instead of asking again", async () => {
  ask.answerWith([
    doneEvent({ assistantContent: [], stopReason: "pause_turn" }),
  ]);
  ask.answerWith(answer("Never asked for."));

  await expect(typeInAsk("A long search")).resolves.toMatchObject({
    success: false,
  });

  expect(ask.sent()).toHaveLength(1);
  expect(ask.lastTurn().answer).toMatchObject({
    kind: "failed",
    code: "bad_response",
  });
});

describe("the conversation tools", () => {
  const pastCall = () => {
    const id = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    if (id === null) throw new Error("no session");
    ask.repositories.session.updateTitle({ id, title: "Pricing call" });
    ask.repositories.conversations.record.transcript({
      sessionId: id,
      stream: "them",
      text: "Our budget is ten thousand.",
    });
    return id;
  };

  test("a search then a read run on this computer, their results go back, and the whole round is kept", async () => {
    const call = pastCall();
    ask.answerWith([
      toolCallEvent({
        calls: [
          {
            id: "t1",
            name: "search_conversations",
            input: { query: "budget" },
          },
        ],
      }),
    ]);
    ask.answerWith([
      toolCallEvent({
        calls: [{ id: "t2", name: "read_conversation", input: { id: call } }],
      }),
    ]);
    ask.answerWith(answer("Their budget is ten thousand."));

    await expect(typeInAsk("What was their budget?")).resolves.toEqual({
      success: true,
    });

    expect(ask.sent()).toHaveLength(3);
    const [, afterSearch, afterRead] = ask.sent();
    const searchResult = afterSearch?.messages.at(-1);
    expect(searchResult).toEqual({
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: "t1",
          content: expect.stringContaining("Pricing call"),
          is_error: false,
        },
      ],
    });
    expect(afterRead?.messages.at(-1)).toEqual({
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: "t2",
          content: expect.stringContaining("Our budget is ten thousand."),
          is_error: false,
        },
      ],
    });
    expect(
      storedChat().map(({ role, content }) => [
        role,
        typeof content === "string" ? content : content.map(({ type }) => type),
      ]),
    ).toEqual([
      ["user", ["text"]],
      ["assistant", ["tool_use"]],
      ["user", ["tool_result"]],
      ["assistant", ["tool_use"]],
      ["user", ["tool_result"]],
      ["assistant", ["text"]],
    ]);
    expect(answers()).toContainEqual(
      expect.objectContaining({
        activity: { kind: "searching_conversations" },
      }),
    );
    expect(answers()).toContainEqual(
      expect.objectContaining({
        activity: { kind: "reading_conversation", title: "Pricing call" },
      }),
    );
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Their budget is ten thousand.",
      thinking: "",
      thinkingMs: null,
      steps: [
        {
          kind: "search_conversations",
          query: "budget",
          at: 0,
          failed: false,
        },
        {
          kind: "read_conversation",
          title: "Pricing call",
          at: 0,
          failed: false,
        },
      ],
      citations: [],
    });
  });

  test("a read of a conversation that is not there goes back as an error", async () => {
    ask.answerWith([
      toolCallEvent({
        calls: [{ id: "t1", name: "read_conversation", input: { id: "nope" } }],
      }),
    ]);

    await typeInAsk("Read it");

    expect(ask.lastSent().messages.at(-1)).toEqual({
      role: "user",
      content: [expect.objectContaining({ tool_use_id: "t1", is_error: true })],
    });
  });
});

describe("the live transcript", () => {
  test("each question carries only the lines said since the last one", async () => {
    ask.listen.sessionId = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    ask.listen.history = ["me: hello", "them: hi"];
    await typeInAsk("First");
    ask.listen.history = [...ask.listen.history, "them: what does it cost?"];
    await typeInAsk("Second");
    await typeInAsk("Third");

    expect(ask.sent().map((request) => lastQuestion(request).text)).toEqual([
      "<transcription>\nme: hello\nthem: hi\n</transcription>\n\nFirst",
      "<transcription>\nthem: what does it cost?\n</transcription>\n\nSecond",
      "Third",
    ]);
  });

  test("a new Listen session sends its transcript from the start", async () => {
    ask.listen.sessionId = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    ask.listen.history = ["me: one", "me: two"];
    await typeInAsk("First");
    ask.listen.sessionId = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    ask.listen.history = ["them: three"];
    await typeInAsk("Second");

    expect(lastQuestion(ask.lastSent()).text).toBe(
      "<transcription>\nthem: three\n</transcription>\n\nSecond",
    );
  });

  test("a definition sends no transcript and leaves its lines for the next question", async () => {
    ask.listen.history = ["me: we use an API"];
    await ask.askService.askFromSummary({ userPrompt: "📘 Define API" });
    await typeInAsk("And now?");

    expect(ask.sent().map((request) => lastQuestion(request).text)).toEqual([
      "📘 Define API",
      "<transcription>\nme: we use an API\n</transcription>\n\nAnd now?",
    ]);
  });
});

describe("compaction", () => {
  test("a chat past the threshold is compacted before the next question, then sent from the summary on", async () => {
    ask.answerWith(longAnswer(COMPACT_AT_TOKENS * 4 + 1000));
    await typeInAsk("Tell me everything");
    ask.answerWith(compacted());
    ask.answerWith(answer("Short now."));

    await typeInAsk("And briefly?");

    const [, compact, next] = ask.sent();
    expect(compact).toMatchObject({ compact: true });
    expect(compact?.messages).toHaveLength(2);
    expect(next).not.toHaveProperty("compact");
    expect(next?.messages[0]).toEqual({
      role: "assistant",
      content: [COMPACTION_BLOCK],
    });
    expect(next?.messages).toHaveLength(2);
    expect(lastQuestion(ask.lastSent()).text).toBe("And briefly?");
    expect(storedChat()).toHaveLength(5);
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Short now.",
      thinking: "",
      thinkingMs: null,
      steps: [],
      citations: [],
    });
  });

  test.each([
    { model: "claude-haiku-5-5" as const, compacts: true },
    { model: "claude-opus-5-6" as const, compacts: false },
  ])(
    "a chat of about 100K inferred tokens on $model compacts: $compacts",
    async ({ model, compacts }) => {
      ask.server.aiSettings = {
        ...ask.server.aiSettings,
        ask: { model, effort: "medium" },
      };
      ask.answerWith(longAnswer(300_000));
      await typeInAsk("Tell me everything");
      const shown = usedOf(ask.lastState());
      if (compacts) ask.answerWith(compacted());

      await typeInAsk("And briefly?");

      expect(shown > 1).toBe(compacts);
      expect(ask.sent().some((request) => request.compact === true)).toBe(
        compacts,
      );
    },
  );

  test.each([
    { tokens: COMPACT_AT_TOKENS - 10_000, compacts: false },
    { tokens: COMPACT_AT_TOKENS + 10_000, compacts: true },
  ])(
    "a chat of $tokens inferred tokens shows its context past full: $compacts, and the next question compacts: $compacts",
    async ({ tokens, compacts }) => {
      ask.answerWith(longAnswer(tokens * 3));
      await typeInAsk("Tell me everything");
      const shown = usedOf(ask.lastState());
      if (compacts) ask.answerWith(compacted());

      await typeInAsk("And briefly?");

      expect(shown > 1).toBe(compacts);
      expect(ask.sent().some((request) => request.compact === true)).toBe(
        compacts,
      );
    },
  );

  test("after a compaction the context shown starts again near empty", async () => {
    ask.answerWith(longAnswer(COMPACT_AT_TOKENS * 4));
    await typeInAsk("Tell me everything");
    ask.answerWith(compacted());
    ask.answerWith(answer("Short now."));

    await typeInAsk("And briefly?");

    expect(usedOf(ask.lastState())).toBeLessThan(0.05);
  });

  test("while a full chat is summarized the Ask window says so, then marks the question that came after", async () => {
    ask.answerWith(longAnswer(COMPACT_AT_TOKENS * 4));
    await typeInAsk("Tell me everything");
    ask.answerWith(compacted());
    ask.answerWith(answer("Short now."));

    await typeInAsk("And briefly?");

    expect(answers()).toContainEqual(
      expect.objectContaining({
        kind: "streaming",
        activity: { kind: "summarizing" },
      }),
    );
    expect(
      ask.lastState().thread.map(({ summarizedBefore }) => summarizedBefore),
    ).toEqual([false, true]);
  });

  test("a chat under the limit is never marked as summarized", async () => {
    ask.answerWith(answer("Earlier answer."));
    await typeInAsk("Earlier question");
    ask.answerWith(answer("Next answer."));

    await typeInAsk("And then?");

    expect(
      ask.lastState().thread.map(({ summarizedBefore }) => summarizedBefore),
    ).toEqual([false, false]);
  });

  test("Greek text counts by its UTF-8 bytes, so a Greek chat compacts where the same length of English does not", async () => {
    ask.answerWith(answer("α".repeat(300_000)));
    await typeInAsk("Πες μου τα πάντα");
    ask.answerWith(compacted());

    await typeInAsk("Και σύντομα;");

    expect(ask.sent()[1]).toMatchObject({ compact: true });
  });

  test("an effort changed before a compaction is said again on the next question", async () => {
    ask.answerWith(answer("Earlier answer."));
    await typeInAsk("Earlier question");
    await ask.aiSettings.set({
      ask: { model: "claude-opus-5-6", effort: "high" },
      listen: { model: "claude-haiku-5-5", effort: "low" },
    });
    ask.answerWith([errorEvent("context_full")]);
    ask.answerWith(compacted());
    ask.answerWith(answer("It fits now."));

    await typeInAsk("One more?");

    const [, full, , retry] = ask.sent();
    expect(full?.messages.at(-1)).toMatchObject({ effort: "high" });
    expect(retry?.messages).toHaveLength(2);
    expect(retry?.messages.at(-1)).toMatchObject({ effort: "high" });
  });

  test("context_full from the server compacts the chat once and asks the question again", async () => {
    ask.answerWith(answer("Earlier answer."));
    await typeInAsk("Earlier question");
    ask.answerWith([errorEvent("context_full")]);
    ask.answerWith(compacted());
    ask.answerWith(answer("It fits now."));

    await expect(typeInAsk("One more?")).resolves.toEqual({ success: true });

    const [, full, compact, retry] = ask.sent();
    expect(full).not.toHaveProperty("compact");
    expect(compact).toMatchObject({ compact: true });
    expect(compact?.messages).toEqual(full?.messages);
    expect(retry).not.toHaveProperty("compact");
    expect(retry?.messages).toEqual([
      { role: "assistant", content: [COMPACTION_BLOCK] },
      full?.messages.at(-1),
    ]);
    expect(lastQuestion(retry ?? ask.lastSent()).text).toBe("One more?");
    expect(
      ask
        .savedSessions()
        .flatMap(({ messages }) => messages)
        .filter(({ role }) => role === "user")
        .map(({ content }) => content),
    ).toEqual(["Earlier question", "One more?"]);
    expect(storedChat().slice(-3)).toEqual([
      { role: "assistant", content: [COMPACTION_BLOCK] },
      full?.messages.at(-1),
      { role: "assistant", content: [{ type: "text", text: "It fits now." }] },
    ]);
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "It fits now.",
      thinking: "",
      thinkingMs: null,
      steps: [],
      citations: [],
    });
  });

  test("after a context_full compaction the context shown starts again near empty", async () => {
    ask.answerWith(longAnswer(COMPACT_AT_TOKENS * 2));
    await typeInAsk("Earlier question");
    ask.answerWith([errorEvent("context_full")]);
    ask.answerWith(compacted());
    ask.answerWith(answer("It fits now."));

    await typeInAsk("One more?");

    expect(usedOf(ask.lastState())).toBeLessThan(0.05);
    expect(ask.lastTurn().summarizedBefore).toBe(true);
  });

  test("context_full again after the compaction shows the failure, with no third try", async () => {
    ask.answerWith([errorEvent("context_full")]);
    ask.answerWith(compacted());
    ask.answerWith([errorEvent("context_full")]);

    await typeInAsk("Hi");

    expect(ask.sent()).toHaveLength(3);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "context_full",
      error: SERVER_MESSAGES.context_full,
    });
  });

  test("context_full after part of the answer has shown fails as before, with no compaction", async () => {
    ask.answerWith([textEvent("So far"), errorEvent("context_full")]);

    await typeInAsk("Hi");

    expect(ask.sent()).toHaveLength(1);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      text: "So far",
      code: "context_full",
    });
  });

  test("context_full whose compaction fails shows the compaction's failure", async () => {
    ask.answerWith([errorEvent("context_full")]);
    ask.answerWith([errorEvent("out_of_credits")]);

    await typeInAsk("Hi");

    expect(ask.sent()).toHaveLength(2);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "out_of_credits",
    });
  });

  test("a failed compaction fails the question and sends nothing more", async () => {
    ask.answerWith(longAnswer(COMPACT_AT_TOKENS * 4 + 1000));
    await typeInAsk("Tell me everything");
    ask.answerWith([errorEvent("upstream")]);

    await typeInAsk("And briefly?");

    expect(ask.sent()).toHaveLength(2);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "upstream",
    });
    expect(storedChat()).toHaveLength(2);
  });
});

describe("a failed answer", () => {
  test("a failed answer still shows the chat's context, counting the text kept", async () => {
    ask.answerWith([
      textEvent("x".repeat(COMPACT_AT_TOKENS)),
      errorEvent("upstream"),
    ]);

    await typeInAsk("Hi");

    expect(usedOf(ask.lastState())).toBeGreaterThan(0.3);
  });

  test.each(
    Object.entries(SERVER_MESSAGES).map(([code, message]) => ({
      code: code as AgentErrorCode,
      message,
    })),
  )(
    "$code shows the server's message, and keeps the text so far",
    async ({ code, message }) => {
      ask.answerWith([textEvent("So far"), errorEvent(code)]);

      await expect(typeInAsk("Hi")).resolves.toEqual({
        success: false,
        error: message,
      });

      expect(ask.lastTurn().answer).toEqual({
        kind: "failed",
        text: "So far",
        thinking: "",
        thinkingMs: null,
        steps: [],
        citations: [],
        code,
        error: message,
      });
      const kept = {
        role: "assistant",
        content: [{ type: "text", text: "So far" }],
      };
      if (code === "refusal") expect(storedChat()).not.toContainEqual(kept);
      else expect(storedChat().at(-1)).toEqual(kept);
    },
  );

  test("an answer cut off at its length limit keeps its text in the chat and says it stopped early", async () => {
    const content = [{ type: "text", text: "The first half" }];
    ask.answerWith([
      textEvent("The first half"),
      doneEvent({ assistantContent: content, stopReason: "max_tokens" }),
    ]);

    await expect(typeInAsk("Hi")).resolves.toMatchObject({ success: false });

    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      text: "The first half",
      code: "cut_off",
    });
    expect(storedChat().at(-1)).toEqual({ role: "assistant", content });
  });

  test("a stream that breaks off is a network failure", async () => {
    ask.server.answerAgentWith({ chunks: [textEvent("Hel")], end: "break" });

    await typeInAsk("Hi");

    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      text: "Hel",
      code: "network",
    });
  });

  test("a stream that ends without done is a bad response", async () => {
    ask.server.answerAgentWith({ chunks: [textEvent("Hel")] });

    await typeInAsk("Hi");

    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "bad_response",
    });
  });

  test("a charged error shows its new balance in the header and still fails", async () => {
    ask.answerWith([
      textEvent("Half"),
      errorEvent("refusal", { charged: CREDITS }),
    ]);

    await typeInAsk("Hi");

    expect(shownBalances()[0]).toBe(CREDITS.balance);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "refusal",
      error: SERVER_MESSAGES.refusal,
    });
  });

  test("an error without Credits, as from an older server, leaves the balance alone and still fails", async () => {
    ask.answerWith([textEvent("Half"), errorEvent("refusal")]);

    await typeInAsk("Hi");

    expect(shownBalances()).toEqual([]);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "refusal",
      error: SERVER_MESSAGES.refusal,
    });
  });

  test("a session WhisperAPP no longer knows is signed out", async () => {
    ask.server.answerOnceWith({
      path: "/api/agent",
      status: 401,
      body: { success: false, error: "Unauthorized", code: 401 },
    });

    await typeInAsk("Hi");

    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "signed_out",
      error: "Unauthorized",
    });
  });

  test("signed out, nothing is sent", async () => {
    ask.user.current = { kind: "signedOut" };

    await typeInAsk("Hi");

    expect(ask.sent()).toEqual([]);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "signed_out",
    });
  });
});

describe("the web tools and the sources", () => {
  test("thinking, then a web search, then the answer show in turn", async () => {
    ask.answerWith([
      thinkingEvent(),
      serverToolEvent("web_search"),
      serverToolEvent("web_fetch"),
      ...answer("Found it."),
    ]);

    await typeInAsk("Look it up");

    expect(
      answers().flatMap((answer) =>
        answer?.kind === "streaming" ? [answer.activity] : [],
      ),
    ).toEqual([
      null,
      { kind: "thinking" },
      { kind: "web_search" },
      { kind: "web_fetch" },
      null,
    ]);
    expect(ask.answerText()).toBe("Found it.");
  });

  test("the model's thinking streams in before the answer, each thinking block its own paragraph", async () => {
    ask.answerWith([
      thinkingEvent(),
      thinkingDeltaEvent("Checking "),
      thinkingDeltaEvent("the call.\n\n"),
      serverToolEvent("web_search"),
      thinkingEvent(),
      thinkingDeltaEvent("The date holds."),
      ...answer("March 1."),
    ]);

    await typeInAsk("When is the renewal?");

    const streamed = answers().flatMap((answer) =>
      answer?.kind === "streaming"
        ? [{ thinking: answer.thinking, text: answer.text }]
        : [],
    );
    expect(streamed).toContainEqual({
      thinking: "Checking the call.\n\n",
      text: "",
    });
    expect(streamed).toContainEqual({
      thinking: "Checking the call.\n\nThe date holds.",
      text: "",
    });
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "March 1.",
      thinking: "Checking the call.\n\nThe date holds.",
      thinkingMs: expect.any(Number),
      steps: [{ kind: "web_search", query: null, at: 0, failed: false }],
      citations: [],
    });
    expect(ask.savedSessions().flatMap(({ messages }) => messages)).toEqual([
      { role: "user", content: "When is the renewal?" },
      { role: "assistant", content: "March 1." },
    ]);
  });

  test("the answer says how long the model thought, leaving out the web search between its thoughts", async () => {
    const wait = (ms: number) => () => vi.setSystemTime(Date.now() + ms);
    ask.answerWith([
      thinkingEvent(),
      thinkingDeltaEvent("Checking the call."),
      wait(3_000),
      serverToolEvent("web_search"),
      wait(20_000),
      thinkingEvent(),
      thinkingDeltaEvent("The date holds."),
      wait(9_000),
      ...answer("March 1."),
    ]);

    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      await typeInAsk("When is the renewal?");
    } finally {
      vi.useRealTimers();
    }

    expect(ask.lastTurn().answer).toMatchObject({
      kind: "done",
      thinkingMs: 12_000,
    });
  });

  test("each step the model took stays with the answer, at the place in the text where it happened", async () => {
    ask.answerWith([
      textEvent("I'll look it up."),
      serverToolEvent("web_search"),
      serverToolEvent("web_fetch"),
      textEvent("Heat pumps save money."),
      doneEvent({
        assistantContent: [
          { type: "text", text: "I'll look it up." },
          {
            type: "server_tool_use",
            id: "s1",
            name: "web_search",
            input: { query: "heat pump cost" },
          },
          { type: "web_search_tool_result", tool_use_id: "s1", content: [] },
          {
            type: "server_tool_use",
            id: "s2",
            name: "web_fetch",
            input: { url: "https://heat.example/guide" },
          },
          {
            type: "web_fetch_tool_result",
            tool_use_id: "s2",
            content: {
              type: "web_fetch_tool_result_error",
              error_code: "url_not_accessible",
            },
          },
          { type: "text", text: "Heat pumps save money." },
        ],
      }),
    ]);

    await typeInAsk("Do heat pumps save money?");

    const at = "I'll look it up.".length;
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "done",
      text: "I'll look it up.\n\nHeat pumps save money.",
      steps: [
        { kind: "web_search", query: "heat pump cost", at, failed: false },
        {
          kind: "web_fetch",
          url: "https://heat.example/guide",
          at,
          failed: true,
        },
      ],
    });
  });

  test("a finished step shows while the answer is still being written", async () => {
    ask.answerWith([serverToolEvent("web_search"), ...answer("Found it.")]);

    await typeInAsk("Look it up");

    expect(answers()).toContainEqual(
      expect.objectContaining({
        kind: "streaming",
        text: "Found it.",
        steps: [{ kind: "web_search", query: null, at: 0, failed: false }],
      }),
    );
  });

  test("a web step that fails after the answer paused is marked as failed", async () => {
    ask.answerWith([
      serverToolEvent("web_search"),
      doneEvent({
        stopReason: "pause_turn",
        assistantContent: [
          {
            type: "server_tool_use",
            id: "s1",
            name: "web_search",
            input: { query: "ferry times" },
          },
        ],
      }),
    ]);
    ask.answerWith([
      textEvent("I couldn't find them."),
      doneEvent({
        assistantContent: [
          {
            type: "web_search_tool_result",
            tool_use_id: "s1",
            content: {
              type: "web_search_tool_result_error",
              error_code: "unavailable",
            },
          },
          { type: "text", text: "I couldn't find them." },
        ],
      }),
    ]);

    await typeInAsk("When is the ferry?");

    expect(ask.lastTurn().answer).toMatchObject({
      kind: "done",
      steps: [{ kind: "web_search", query: "ferry times", failed: true }],
    });
  });

  test("a web step still running when the answer is stopped is not kept", async () => {
    ask.server.answerAgentWith({
      chunks: [serverToolEvent("web_search")],
      end: "hold",
    });
    const asking = typeInAsk("Look it up");
    await expect
      .poll(() => {
        const answer = ask.lastTurn().answer;
        return answer.kind === "streaming" ? answer.activity : null;
      })
      .toEqual({ kind: "web_search" });

    ask.askService.interruptStream();
    await asking;

    expect(ask.lastTurn().answer).toMatchObject({
      kind: "interrupted",
      steps: [],
    });
  });

  test("an answer stopped while thinking keeps the thinking so far, with no length to show", async () => {
    ask.server.answerAgentWith({
      chunks: [thinkingEvent(), thinkingDeltaEvent("Reading the screen.")],
      end: "hold",
    });
    const asking = typeInAsk("What is this?");
    await expect
      .poll(() => {
        const answer = ask.lastTurn().answer;
        return answer.kind === "streaming" ? answer.thinking : "";
      })
      .toBe("Reading the screen.");

    ask.askService.interruptStream();
    await asking;

    expect(ask.lastTurn().answer).toEqual({
      kind: "interrupted",
      text: "",
      thinking: "Reading the screen.",
      thinkingMs: null,
      steps: [],
      citations: [],
    });
  });

  test("the sources the answer cites are shown once each; an untitled one by its host, a broken one dropped", async () => {
    const cited = (citations: unknown[]) => ({
      type: "text",
      text: "x",
      citations,
    });
    ask.answerWith([
      textEvent("Result"),
      doneEvent({
        assistantContent: [
          cited([
            {
              type: "web_search_result_location",
              url: "https://a.com/1",
              title: "A",
            },
            {
              type: "web_search_result_location",
              url: "https://b.com/2",
              title: null,
            },
            {
              type: "web_search_result_location",
              url: "not a url",
              title: "Broken",
            },
          ]),
          cited([{ url: "https://a.com/1", title: "A again" }, "a string"]),
        ],
      }),
    ]);

    await typeInAsk("Search it");

    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Result",
      thinking: "",
      thinkingMs: null,
      steps: [],
      citations: [
        { url: "https://a.com/1", title: "A" },
        { url: "https://b.com/2", title: "b.com" },
      ],
    });
  });

  test("an event the desktop does not know is skipped", async () => {
    ask.answerWith([
      "event: ping\ndata: {}\n\n",
      ": a comment\n\n",
      ...answer("Fine"),
    ]);

    await typeInAsk("Hi");

    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Fine",
      thinking: "",
      thinkingMs: null,
      steps: [],
      citations: [],
    });
  });

  test("a new question while one streams marks the first interrupted", async () => {
    ask.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
    const first = typeInAsk("First");
    await expect.poll(() => ask.answerText()).toBe("Half");

    ask.answerWith(answer("Second answer"));
    await typeInAsk("Second");
    await first;

    expect(ask.lastState().thread.map(({ answer }) => answer)).toEqual([
      {
        kind: "interrupted",
        text: "Half",
        thinking: "",
        thinkingMs: null,
        steps: [],
        citations: [],
      },
      {
        kind: "done",
        text: "Second answer",
        thinking: "",
        thinkingMs: null,
        steps: [],
        citations: [],
      },
    ]);
  });
});

describe("the AI settings", () => {
  test("are read once and kept, and a save keeps what the server answers", async () => {
    await expect(ask.aiSettings.get()).resolves.toMatchObject({
      kind: "loaded",
      settings: { ask: { model: "claude-opus-5-6" } },
    });
    await ask.aiSettings.get();
    expect(
      ask.server.requests.filter((r) => r === "GET /api/settings/ai"),
    ).toHaveLength(1);

    await expect(
      ask.aiSettings.set({
        ask: { model: "claude-sonnet-5-6", effort: "high" },
        listen: { model: "claude-haiku-5-5", effort: "low" },
      }),
    ).resolves.toMatchObject({
      kind: "loaded",
      settings: { ask: { model: "claude-sonnet-5-6", effort: "high" } },
    });
    await expect(ask.aiSettings.get()).resolves.toMatchObject({
      settings: { listen: { model: "claude-haiku-5-5", effort: "low" } },
    });
    expect(
      ask.server.requests.filter((r) => r.endsWith("/api/settings/ai")),
    ).toEqual(["GET /api/settings/ai", "PUT /api/settings/ai"]);
  });

  test("a refresh, as on sign-in, reads them again", async () => {
    await ask.aiSettings.get();
    ask.server.aiSettings = {
      ...ask.server.aiSettings,
      ask: { model: "claude-fable-5-2", effort: "max" },
    };

    await ask.aiSettings.refresh();

    await expect(ask.aiSettings.get()).resolves.toMatchObject({
      settings: { ask: { model: "claude-fable-5-2", effort: "max" } },
    });
  });

  test("another desktop session reads them again", async () => {
    await ask.aiSettings.get();
    ask.user.current = {
      kind: "signedIn",
      sessionUuid: "other-session",
      profile: { uid: "ann" },
    };

    await ask.aiSettings.get();

    expect(
      ask.server.requests.filter((r) => r === "GET /api/settings/ai"),
    ).toHaveLength(2);
  });

  test("a model the plan does not allow is refused as model_not_allowed, and the kept ones stay", async () => {
    ask.server.aiSettings = {
      ...ask.server.aiSettings,
      allowedModels: ["claude-haiku-5-5"],
    };
    await ask.aiSettings.get();

    await expect(
      ask.aiSettings.set({
        ask: { model: "claude-opus-5-6", effort: "high" },
        listen: { model: "claude-haiku-5-5", effort: "low" },
      }),
    ).resolves.toEqual({
      kind: "failed",
      failure: {
        code: "model_not_allowed",
        message: "This model needs a paid plan.",
      },
    });
    await expect(ask.aiSettings.get()).resolves.toMatchObject({
      settings: { ask: { effort: "medium" } },
    });
  });

  test("signed out, they are not read", async () => {
    ask.user.current = { kind: "signedOut" };

    await expect(ask.aiSettings.get()).resolves.toEqual({
      kind: "failed",
      failure: { code: "signed_out", message: "Sign in to use Whisper." },
    });
    expect(ask.server.requests).toEqual([]);
  });

  test("an answer that is not the settings is a bad response", async () => {
    ask.server.answerOnceWith({
      path: "/api/settings/ai",
      body: { success: true, data: { ask: "opus" } },
    });

    await expect(ask.aiSettings.get()).resolves.toMatchObject({
      kind: "failed",
      failure: { code: "bad_response" },
    });
  });

  test("a failed read fails the question before anything is asked", async () => {
    ask.server.answerOnceWith({
      path: "/api/settings/ai",
      status: 500,
      body: { success: false, error: "Server error" },
    });

    await typeInAsk("Hi");

    expect(ask.sent()).toEqual([]);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "rejected",
      error: "Server error",
    });
  });
});

describe("a change of account or plan", () => {
  const bob: CurrentUser = {
    kind: "signedIn",
    sessionUuid: "bob-session",
    profile: { uid: "bob" },
  };

  test("signing in as someone else ends the chat, so nothing of it is sent for them", async () => {
    ask.answerWith(answer("Ann's answer."));
    await typeInAsk("Ann's question");

    ask.user.current = bob;
    await typeInAsk("Bob's question");

    const [first, second] = ask.sent();
    expect(second?.conversationId).not.toBe(first?.conversationId);
    expect(second?.messages).toHaveLength(1);
    expect(lastQuestion(ask.lastSent()).text).toBe("Bob's question");
  });

  test("signing in as someone else shows the new chat's context, not the old one's", async () => {
    ask.answerWith(longAnswer(COMPACT_AT_TOKENS * 2));
    await typeInAsk("Ann's question");

    ask.user.current = bob;
    await typeInAsk("Bob's question");

    expect(usedOf(ask.lastState())).toBeLessThan(0.05);
  });

  test("signing out ends the chat, even when the same person signs back in", async () => {
    await typeInAsk("Before");

    ask.user.current = { kind: "signedOut" };
    await typeInAsk("While signed out");
    ask.user.current = ann;
    await typeInAsk("After");

    expect(ask.sent()).toHaveLength(2);
    expect(ask.lastSent().messages).toHaveLength(1);
  });

  test("model_not_allowed reloads the settings and Credits, and the chat goes on with the server's model", async () => {
    await typeInAsk("One");
    ask.server.aiSettings = {
      ...ask.server.aiSettings,
      ask: { model: "claude-haiku-5-5", effort: "low" },
      allowedModels: ["claude-haiku-5-5"],
    };
    ask.answerWith([errorEvent("model_not_allowed")]);
    await typeInAsk("Two");
    await vi.waitFor(() =>
      expect(ask.lastState().chat?.ai.model).toBe("claude-haiku-5-5"),
    );

    await typeInAsk("Three");

    expect(ask.sent().map(({ model }) => model)).toEqual([
      "claude-opus-5-6",
      "claude-opus-5-6",
      "claude-haiku-5-5",
    ]);
    expect(ask.lastSent().messages[0]).toEqual(ask.firstSent().messages[0]);
    expect(ask.lastState().thread).toHaveLength(3);
    expect(ask.server.requests).toContain("GET /api/credits");
    expect(
      ask.windows
        .argsSentTo({ window: "settings", channel: "settings:ai-changed" })
        .at(-1),
    ).toEqual([ask.server.aiSettings]);
  });

  test("a question asked while a model choice is still saving waits for the save", async () => {
    await ask.aiSettings.get();
    const saving = ask.aiSettings.set({
      ask: { model: "claude-sonnet-5-6", effort: "high" },
      listen: { model: "claude-haiku-5-5", effort: "low" },
    });

    await typeInAsk("Hi");

    await expect(saving).resolves.toMatchObject({ kind: "loaded" });
    expect(ask.firstSent()).toMatchObject({
      model: "claude-sonnet-5-6",
      effort: "high",
    });
  });
});
