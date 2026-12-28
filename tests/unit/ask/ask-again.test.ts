import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AskChatIdSchema } from "@/shared/ask-thread";
import { answer, errorEvent, textEvent } from "@/tests/support/agent-events";
import { createAskSetup, lastQuestion } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
});

afterEach(() => ask.close());

const typeInAsk = (userPrompt: string) =>
  ask.askService.askFromAskWindow({ userPrompt, useScreenCapture: false });

const askAgain = ({ turnId, text }: { turnId: number; text: string }) =>
  ask.askService.askAgain({ turnId, userPrompt: text });

const questions = () => ask.lastState().thread.map(({ question }) => question);

const turnAsking = (question: string) => {
  const turn = ask
    .lastState()
    .thread.find((candidate) => candidate.question === question);
  if (!turn) throw new Error(`no turn asks "${question}"`);
  return turn.id;
};

async function askThree() {
  for (const [question, text] of [
    ["First", "One"],
    ["Second", "Two"],
    ["Third", "Three"],
  ] as const) {
    ask.answerWith(answer(text));
    await typeInAsk(question);
  }
}

describe("asking a question again", () => {
  test("replaces the last answer and sends the chat as it was before it", async () => {
    await askThree();
    ask.answerWith(answer("Three, better"));

    await expect(
      askAgain({ turnId: turnAsking("Third"), text: "Third" }),
    ).resolves.toEqual({ success: true });

    expect(questions()).toEqual(["First", "Second", "Third"]);
    expect(ask.answerText()).toBe("Three, better");
    expect(ask.lastSent().messages).toHaveLength(5);
    expect(lastQuestion(ask.lastSent()).text).toBe("Third");
  });

  test("with new words, drops the later questions from the chat and the Conversation", async () => {
    await askThree();
    ask.answerWith(answer("Two, changed"));

    await askAgain({ turnId: turnAsking("Second"), text: "Second, changed" });

    expect(questions()).toEqual(["First", "Second, changed"]);
    expect(ask.lastSent().messages).toHaveLength(3);
    const [conversation] = ask.savedSessions();
    expect(conversation?.messages).toEqual([
      { role: "user", content: "First" },
      { role: "assistant", content: "One" },
      { role: "user", content: "Second, changed" },
      { role: "assistant", content: "Two, changed" },
    ]);
  });

  test("stays in the same chat when its first question is asked again", async () => {
    await askThree();
    const before = ask.lastState().chat?.id;
    ask.answerWith(answer("Again"));

    await askAgain({ turnId: turnAsking("First"), text: "First" });

    expect(questions()).toEqual(["First"]);
    expect(ask.lastState().chat?.id).toBe(before);
    expect(ask.savedSessions()).toHaveLength(1);
  });

  test("works after a failed answer", async () => {
    ask.answerWith([errorEvent("upstream")]);
    await typeInAsk("Will it work?");
    expect(ask.lastTurn().answer.kind).toBe("failed");
    ask.answerWith(answer("Yes"));

    await askAgain({
      turnId: turnAsking("Will it work?"),
      text: "Will it work?",
    });

    expect(questions()).toEqual(["Will it work?"]);
    expect(ask.answerText()).toBe("Yes");
    expect(ask.lastSent().messages).toHaveLength(1);
  });

  test("stops an answer that is still arriving and keeps none of it", async () => {
    ask.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
    const slow = typeInAsk("Slow one");
    await vi.waitFor(() => expect(ask.answerText()).toBe("Half"));
    ask.answerWith(answer("Quick"));

    await askAgain({ turnId: turnAsking("Slow one"), text: "Quick one" });
    await slow;

    expect(questions()).toEqual(["Quick one"]);
    expect(ask.answerText()).toBe("Quick");
    expect(ask.lastSent().messages).toHaveLength(1);
    expect(ask.savedSessions()[0]?.messages).toEqual([
      { role: "user", content: "Quick one" },
      { role: "assistant", content: "Quick" },
    ]);
  });

  test("sends again the lines of the recording that went with the question", async () => {
    ask.listen.sessionId = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    ask.listen.history = ["Them: The budget is 40 thousand"];
    ask.answerWith(answer("Say yes."));
    await ask.askService.askFromSummary({ userPrompt: "What should I say?" });
    expect(lastQuestion(ask.lastSent()).text).toContain("40 thousand");
    ask.answerWith(answer("Say no."));

    await askAgain({
      turnId: ask.lastTurn().id,
      text: ask.lastTurn().question,
    });

    expect(lastQuestion(ask.lastSent()).text).toContain("40 thousand");
    expect(ask.lastSent().messages).toHaveLength(1);
  });

  test("works in a chat opened from the list", async () => {
    await askThree();
    const chatId = AskChatIdSchema.parse(ask.lastSent().conversationId);
    ask.askService.newChat();
    await ask.askService.reopenChat({ chatId });
    ask.answerWith(answer("Two, changed"));

    await askAgain({ turnId: turnAsking("Second"), text: "Second, changed" });

    expect(questions()).toEqual(["First", "Second, changed"]);
    expect(ask.lastSent()).toMatchObject({ conversationId: chatId });
    expect(ask.lastSent().messages).toHaveLength(3);
  });

  test("says so when the question is not in the chat any more", async () => {
    await askThree();
    const turnId = turnAsking("Third");
    ask.askService.newChat();
    const sentBefore = ask.sent().length;

    await expect(askAgain({ turnId, text: "Third" })).resolves.toMatchObject({
      success: false,
    });

    expect(ask.sent()).toHaveLength(sentBefore);
    expect(ask.lastState().thread).toEqual([]);
  });
});
