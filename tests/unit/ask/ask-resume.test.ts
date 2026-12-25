import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AskChatIdSchema } from "@/shared/ask-thread";
import { SessionIdSchema } from "@/shared/session-id";
import {
  answer,
  compacted,
  doneEvent,
  errorEvent,
  textEvent,
  thinkingDeltaEvent,
  thinkingEvent,
  toolCallEvent,
} from "@/tests/support/agent-events";
import { createAskSetup, lastQuestion } from "./ask-setup";

type Ask = ReturnType<typeof createAskSetup>;

const PAST_THE_LIMIT = "x".repeat(500_000);

let directory: string;
let open: Ask[];

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "ask-resume-"));
  open = [];
});

afterEach(() => {
  for (const ask of open) ask.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

function startApp(file: string): Ask {
  const ask = createAskSetup({ path: path.join(directory, file) });
  ask.preset.personalization = "I sell cheese in Χανιά.";
  open.push(ask);
  return ask;
}

const chatIdOf = (ask: Ask) =>
  AskChatIdSchema.parse(ask.firstSent().conversationId);

const thought = ({ text, signature }: { text: string; signature: string }) => ({
  type: "thinking",
  thinking: text,
  signature,
});

async function holdAChat(ask: Ask) {
  const listenSession = ask.repositories.session.create({
    userId: "ann",
    type: "listen",
  });
  ask.listen.sessionId = SessionIdSchema.parse(listenSession);
  ask.listen.history = ["Them: How much is the graviera?", "Me: Let me check"];

  ask.answerWith([
    thinkingEvent(),
    thinkingDeltaEvent("They ask about the price."),
    textEvent("Say 14 euros."),
    doneEvent({
      assistantContent: [
        thought({ text: "They ask about the price.", signature: "sig-1" }),
        { type: "text", text: "Say 14 euros." },
      ],
      containerId: "container-1",
    }),
  ]);
  await ask.askService.askFromSummary({
    userPrompt: "What should I say next?",
  });

  ask.answerWith(answer(`I see a price list. ${PAST_THE_LIMIT}`));
  await ask.askService.askFromAskWindow({
    userPrompt: "What is on my screen; καφέ ☕?",
    useScreenCapture: true,
  });

  ask.answerWith(compacted());
  ask.answerWith([
    toolCallEvent({
      before: [thought({ text: "", signature: "sig-2" })],
      calls: [
        {
          id: "toolu_1",
          name: "search_conversations",
          input: { query: "graviera" },
        },
      ],
      containerId: "container-2",
    }),
  ]);
  ask.answerWith([
    textEvent("You spoke about it today."),
    doneEvent({
      assistantContent: [{ type: "text", text: "You spoke about it today." }],
      containerId: "container-2",
    }),
  ]);
  const settings = await ask.aiSettings.get();
  if (settings.kind === "failed") throw new Error(settings.failure.message);
  await ask.aiSettings.set({
    ask: { model: "claude-opus-5-6", effort: "high" },
    listen: settings.settings.listen,
  });
  await ask.askService.askFromAskWindow({
    userPrompt: "When did we last talk about graviera?",
    useScreenCapture: false,
  });
}

async function askAgain(ask: Ask): Promise<string> {
  ask.answerWith(answer("Yes."));
  await ask.askService.askFromAskWindow({
    userPrompt: "And is that still true?",
    useScreenCapture: true,
  });
  return ask.lastSentBytes();
}

const type = ({
  ask,
  text,
  screenshot = false,
}: {
  ask: Ask;
  text: string;
  screenshot?: boolean;
}) =>
  ask.askService.askFromAskWindow({
    userPrompt: text,
    useScreenCapture: screenshot,
  });

async function stopHalfway(ask: Ask) {
  ask.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
  const sending = type({ ask, text: "A long one, please" });
  await vi.waitFor(() => expect(ask.answerText()).toBe("Half"));
  ask.askService.interruptStream();
  await sending;
}

function onScreen(ask: Ask) {
  const shots = new Map(
    ask.windows
      .argsSentTo({ window: "ask", channel: "ask:screenshot" })
      .map(([{ turnId, screenshot }]) => [turnId, screenshot.base64]),
  );
  return ask.lastState().thread.map(({ id, ...turn }) => ({
    ...turn,
    screenshot: shots.get(id) ?? null,
  }));
}

function restart({ from, as }: { from: Ask; as: string }): Ask {
  from.copyDatabaseTo(path.join(directory, as));
  const restarted = startApp(as);
  restarted.server.aiSettings = from.server.aiSettings;
  return restarted;
}

const titlesOf = ({ ask, query = "" }: { ask: Ask; query?: string }) =>
  ask.repositories.askChats
    .forUser("ann")
    .list({ query })
    .map(({ title }) => title);

describe("a chat opened again after a restart", () => {
  test("sends the same bytes as a chat that was never closed", async () => {
    const neverClosed = startApp("whisper.db");
    await holdAChat(neverClosed);
    const restarted = restart({ from: neverClosed, as: "closed.db" });

    await restarted.askService.reopenChat({ chatId: chatIdOf(neverClosed) });

    expect(await askAgain(restarted)).toBe(await askAgain(neverClosed));
  });

  test("goes on with the model chosen last, asked with it or not", async () => {
    const neverClosed = startApp("whisper.db");
    await holdAChat(neverClosed);
    neverClosed.askService.useModel({ model: "claude-sonnet-5-6" });
    const restarted = restart({ from: neverClosed, as: "closed.db" });

    await restarted.askService.reopenChat({ chatId: chatIdOf(neverClosed) });

    expect(restarted.lastState().chat?.ai.model).toBe("claude-sonnet-5-6");
    expect(await askAgain(restarted)).toBe(await askAgain(neverClosed));
    expect(restarted.lastSent().model).toBe("claude-sonnet-5-6");
  });

  test("shows every turn as it was, the failed and the stopped ones too", async () => {
    const before = startApp("whisper.db");
    await holdAChat(before);
    before.answerWith([textEvent("It starts, "), errorEvent("upstream")]);
    await type({ ask: before, text: "Does this fail?" });
    await stopHalfway(before);
    before.server.answerAgentWith({ chunks: [], end: "hold" });
    const waiting = type({ ask: before, text: "Stopped before a word" });
    before.askService.interruptStream();
    await waiting;
    const shown = onScreen(before);
    const after = restart({ from: before, as: "closed.db" });

    await after.askService.reopenChat({ chatId: chatIdOf(before) });

    expect(shown.map(({ answer: { kind } }) => kind)).toEqual([
      "done",
      "done",
      "done",
      "failed",
      "interrupted",
      "interrupted",
    ]);
    expect(shown.some(({ summarizedBefore }) => summarizedBefore)).toBe(true);
    expect(shown.some(({ screenshot }) => screenshot !== null)).toBe(true);
    expect(shown[2]?.answer).toMatchObject({
      steps: [{ kind: "search_conversations", query: "graviera" }],
    });
    expect(onScreen(after)).toEqual(shown);
    expect(after.lastState().chat).toEqual(before.lastState().chat);
  });

  test("shows a question the app was closed on as stopped", async () => {
    const before = startApp("whisper.db");
    before.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
    const sending = type({ ask: before, text: "Are you there?" });
    await vi.waitFor(() => expect(before.answerText()).toBe("Half"));
    const after = restart({ from: before, as: "crashed.db" });

    await after.askService.reopenChat({ chatId: chatIdOf(before) });

    expect(onScreen(after)).toMatchObject([
      { question: "Are you there?", answer: { kind: "interrupted", text: "" } },
    ]);
    before.askService.interruptStream();
    await sending;
  });

  test("another user's chat stays closed", async () => {
    const ask = startApp("whisper.db");
    ask.answerWith(answer("Hello"));
    await type({ ask, text: "Hi" });
    ask.askService.newChat();
    ask.user.current = {
      kind: "signedIn",
      sessionUuid: "bob-session",
      profile: { uid: "bob" },
    };

    const outcome = await ask.askService.reopenChat({ chatId: chatIdOf(ask) });

    expect(outcome.success).toBe(false);
    expect(ask.lastState().thread).toEqual([]);
  });
});

describe("going back to an earlier chat", () => {
  test("while an answer streams, keeps what had arrived and continues the other one", async () => {
    const ask = startApp("whisper.db");
    ask.answerWith(answer("Paris"));
    await type({ ask, text: "Capital of France?" });
    const first = chatIdOf(ask);
    ask.askService.newChat();
    ask.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
    const sending = type({ ask, text: "Tell me a story" });
    await vi.waitFor(() => expect(ask.answerText()).toBe("Half"));
    const second = AskChatIdSchema.parse(ask.lastSent().conversationId);

    await ask.askService.reopenChat({ chatId: first });
    await sending;

    expect(onScreen(ask).map(({ question }) => question)).toEqual([
      "Capital of France?",
    ]);
    ask.answerWith(answer("Berlin"));
    await type({ ask, text: "And Germany?" });
    expect(ask.lastSent()).toMatchObject({ conversationId: first });
    expect(ask.lastSent().messages).toHaveLength(3);
    await ask.askService.reopenChat({ chatId: second });
    expect(onScreen(ask)).toMatchObject([
      {
        question: "Tell me a story",
        answer: { kind: "interrupted", text: "Half" },
      },
    ]);
  });

  test("does not send the lines of the recording again", async () => {
    const ask = startApp("whisper.db");
    ask.listen.sessionId = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    ask.listen.history = ["Them: Is it aged?"];
    ask.answerWith(answer("Say yes."));
    await ask.askService.askFromSummary({
      userPrompt: "What should I say next?",
    });
    ask.askService.newChat();
    ask.listen.history = [...ask.listen.history, "Me: Yes, 12 months"];

    await ask.askService.reopenChat({ chatId: chatIdOf(ask) });
    ask.answerWith(answer("Offer a taste."));
    await ask.askService.askFromSummary({
      userPrompt: "What should I say next?",
    });

    expect(lastQuestion(ask.lastSent()).text).toBe(
      "<transcription>\nMe: Yes, 12 months\n</transcription>\n\nWhat should I say next?",
    );
  });
});

describe("the list of past chats", () => {
  test("puts the chat asked last on top, not the one started last", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000_000 });
    const ask = startApp("whisper.db");
    ask.answerWith(answer("One"));
    await type({ ask, text: "First chat" });
    ask.askService.newChat();
    vi.setSystemTime(2_000_000);
    ask.answerWith(answer("Two"));
    await type({ ask, text: "Second chat" });
    vi.setSystemTime(3_000_000);
    await ask.askService.reopenChat({ chatId: chatIdOf(ask) });
    expect(titlesOf({ ask })).toEqual(["Second chat", "First chat"]);

    ask.answerWith(answer("Three"));
    await type({ ask, text: "More of the first" });
    vi.useRealTimers();

    expect(titlesOf({ ask })).toEqual(["First chat", "Second chat"]);
  });

  test("gives two chats of one recording a title each", async () => {
    const ask = startApp("whisper.db");
    ask.listen.sessionId = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    ask.answerWith(answer("One"));
    await type({ ask, text: "About the price" });
    ask.askService.newChat();
    ask.answerWith(answer("Two"));
    await type({ ask, text: "About the delivery" });

    expect(titlesOf({ ask })).toEqual([
      "About the delivery",
      "About the price",
    ]);
  });

  test("finds a Greek word without its accent, in titles, questions and answers", async () => {
    const ask = startApp("whisper.db");
    ask.answerWith(answer("Ο Καφές της Χίου."));
    await type({ ask, text: "Τι να πιω;" });
    ask.askService.newChat();
    ask.answerWith(answer("Ναι"));
    await type({ ask, text: "Έχει ΚΑΦΈ το γραφείο;" });
    ask.askService.newChat();
    ask.answerWith(answer("Tea"));
    await type({ ask, text: "Tea?" });

    expect(titlesOf({ ask, query: "καφε" })).toEqual([
      "Έχει ΚΑΦΈ το γραφείο;",
      "Τι να πιω;",
    ]);
    expect(titlesOf({ ask, query: '"* OR' })).toEqual([]);
    expect(titlesOf({ ask, query: "  " })).toHaveLength(3);
  });
});
