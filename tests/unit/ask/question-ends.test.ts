import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { SessionId } from "@/shared/session-id";
import { answer, textEvent } from "@/tests/support/agent-events";
import { createAskSetup, lastQuestion } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
});

afterEach(() => ask.close());

const typeInAsk = (userPrompt: string) =>
  ask.askService.askFromAskWindow({ userPrompt, useScreenCapture: false });

const deleteConversation = (sessionId: SessionId) =>
  ask.repositories.conversations.forUser("ann").remove(sessionId);

const onlyConversation = () => {
  const [conversation, ...others] = ask.savedSessions();
  if (!conversation || others.length > 0)
    throw new Error("expected exactly one Conversation");
  return conversation;
};

async function untilSaved() {
  for (let waited = 0; ask.savedSessions().length === 0; waited += 1) {
    if (waited === 1000) throw new Error("no Conversation was saved");
    await Promise.resolve();
  }
}

const NOT_ANSWERED = {
  success: false,
  error: "Whisper could not answer this question.",
};

describe("a Conversation deleted in the dashboard", () => {
  test("the next question starts a new Ask chat in a new Conversation", async () => {
    ask.answerWith(answer("One"));
    await typeInAsk("First question");
    const deleted = onlyConversation().id;
    deleteConversation(deleted);

    ask.answerWith(answer("Two"));
    await expect(typeInAsk("Second question")).resolves.toEqual({
      success: true,
    });

    expect(ask.lastTurn().answer).toMatchObject({ kind: "done", text: "Two" });
    expect(ask.lastSent().messages).toHaveLength(1);
    expect(onlyConversation().id).not.toBe(deleted);
    expect(onlyConversation().messages).toEqual([
      { role: "user", content: "Second question" },
      { role: "assistant", content: "Two" },
    ]);

    ask.answerWith(answer("Three"));
    await typeInAsk("Third question");
    expect(ask.lastSent().messages).toHaveLength(3);
    expect(onlyConversation().messages).toHaveLength(4);
  });

  test("while its answer streams, the question fails with the text already shown, and the next one is answered", async () => {
    ask.answerWith([
      textEvent("Hel"),
      () => deleteConversation(onlyConversation().id),
      ...answer("lo"),
    ]);
    await expect(typeInAsk("First question")).resolves.toEqual(NOT_ANSWERED);
    expect(ask.lastTurn().answer).toMatchObject({
      kind: "failed",
      code: "rejected",
      text: "Hello",
    });

    ask.answerWith(answer("Two"));
    await expect(typeInAsk("Second question")).resolves.toEqual({
      success: true,
    });
    expect(onlyConversation().messages).toEqual([
      { role: "user", content: "Second question" },
      { role: "assistant", content: "Two" },
    ]);
  });

  test("of the meeting still being heard, a question is answered in a Conversation of its own", async () => {
    const meeting = ask.repositories.session.create({
      userId: "ann",
      type: "listen",
    });
    if (meeting === null) throw new Error("the meeting was not saved");
    ask.listen.sessionId = meeting;
    ask.listen.history = ["me: We ship on Friday."];
    deleteConversation(meeting);

    ask.answerWith(answer("On Friday"));
    await expect(typeInAsk("When do we ship?")).resolves.toEqual({
      success: true,
    });

    expect(lastQuestion(ask.lastSent()).text).toContain("We ship on Friday.");
    expect(onlyConversation()).toMatchObject({
      session_type: "ask",
      title: "When do we ship?",
    });
  });
});

describe("a question given up before it is sent", () => {
  test.each([
    ["stopped", () => ask.askService.interruptStream()],
    ["left for a new chat", () => ask.askService.newChat()],
  ])("%s, leaves no Conversation behind", async (_how, giveUp) => {
    const sending = typeInAsk("Never mind");
    giveUp();
    await sending;

    expect(ask.savedSessions()).toEqual([]);
    expect(ask.sent()).toEqual([]);
  });

  test("stopped the moment its Conversation is saved, never leaves it empty", async () => {
    await ask.aiSettings.get();
    const sending = typeInAsk("Never mind");
    await untilSaved();
    ask.askService.interruptStream();
    await sending;

    expect(onlyConversation().messages).toEqual([
      { role: "user", content: "Never mind" },
    ]);
  });

  test("replaced by another question, leaves only the Conversation of the second", async () => {
    ask.answerWith(answer("Two"));
    const first = typeInAsk("Never mind");
    await typeInAsk("This one");
    await first;

    expect(onlyConversation().messages).toEqual([
      { role: "user", content: "This one" },
      { role: "assistant", content: "Two" },
    ]);
  });
});

test("a question that cannot be saved shows as failed instead of waiting for ever", async () => {
  ask.close();

  await expect(typeInAsk("Hi")).resolves.toEqual(NOT_ANSWERED);

  expect(ask.lastTurn().answer).toMatchObject({
    kind: "failed",
    code: "rejected",
    error: NOT_ANSWERED.error,
  });
});

test("a question whose answer can no longer be saved still ends, with the text already shown", async () => {
  ask.answerWith([textEvent("Hel"), () => ask.close(), ...answer("lo")]);

  await expect(typeInAsk("Hi")).resolves.toEqual(NOT_ANSWERED);

  expect(ask.lastTurn().answer).toMatchObject({
    kind: "failed",
    code: "rejected",
    text: "Hello",
  });
});

test("a question whose window went away does not block Cmd+Enter once Ask is back", async () => {
  ask.windows.close("ask");
  await typeInAsk("Lost");
  ask.windows.open("ask", { visible: true });

  ask.answerWith(answer("Next step"));
  await ask.askService.nextStep();

  expect(ask.lastTurn().answer).toMatchObject({
    kind: "done",
    text: "Next step",
  });
});
