import fs from "fs";
import os from "os";
import path from "path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { CurrentUser } from "@/main/auth/current-user";
import { AskChatIdSchema, type AskChatId } from "@/shared/ask-thread";
import { SESSION_TITLE_MAX_LENGTH } from "@/shared/session-title";
import {
  answer,
  errorEvent,
  textEvent,
  toolCallEvent,
} from "@/tests/support/agent-events";
import { createAskSetup } from "./ask-setup";

type Ask = ReturnType<typeof createAskSetup>;

const TITLE_CALL = "POST /api/agent/title";

let directory: string;
let file: string;
let ask: Ask;

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "ask-chat-changes-"));
  file = path.join(directory, "whisper.db");
  ask = createAskSetup({ path: file });
});

afterEach(() => {
  ask.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

const type = (text: string, { withScreen = false } = {}) =>
  ask.askService.askFromAskWindow({
    userPrompt: text,
    useScreenCapture: withScreen,
  });

const chats = (query = "") => ask.askService.listChats({ query });

const titles = () => chats().map(({ title }) => title);

const lastChatId = (): AskChatId =>
  AskChatIdSchema.parse(ask.lastSent().conversationId);

const titleCalls = () =>
  ask.server.received.filter(({ path }) => path === "/api/agent/title");

const serverNamesIt = (title: string) =>
  ask.server.answerOnceWith({
    path: "/api/agent/title",
    body: { success: true, data: { title } },
  });

const titleWasAskedFor = (times = 1) =>
  vi.waitFor(() =>
    expect(
      ask.server.requests.filter((request) => request === TITLE_CALL),
    ).toHaveLength(times),
  );

const bob: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "bob-session",
  profile: { uid: "bob" },
};

const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

function startRecording() {
  const sessionId = ask.repositories.session.create({
    userId: "ann",
    type: "listen",
  });
  ask.listen.sessionId = sessionId;
  if (sessionId === null) throw new Error("no recording was started");
  return sessionId;
}

function rowsPerTable(): Record<string, number> {
  const db = new Database(file, { readonly: true });
  const count = (table: string) =>
    db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get() as number;
  const counts = Object.fromEntries(
    [
      "sessions",
      "transcripts",
      "summaries",
      "ai_messages",
      "ask_chats",
      "ask_chat_messages",
      "ask_chat_turns",
      "ask_chat_search",
    ].map((table) => [table, count(table)]),
  );
  db.close();
  return counts;
}

const filesHolding = (word: string): string[] =>
  fs
    .readdirSync(directory)
    .filter((name) =>
      fs.readFileSync(path.join(directory, name)).includes(Buffer.from(word)),
    );

describe("the title Haiku writes", () => {
  test("replaces the first words of the question after the first answer", async () => {
    serverNamesIt("Θερμοκρασία ωρίμανσης γραβιέρας");
    ask.answerWith(answer("Στους 14 βαθμούς."));

    await type("Σε τι θερμοκρασία ωριμάζει η γραβιέρα;");

    await vi.waitFor(() =>
      expect(titles()).toEqual(["Θερμοκρασία ωρίμανσης γραβιέρας"]),
    );
    expect(titleCalls().map(({ body }) => body)).toEqual([
      {
        question: "Σε τι θερμοκρασία ωριμάζει η γραβιέρα;",
        answer: "Στους 14 βαθμούς.",
      },
    ]);
    expect(chats("ωριμανσης")).toHaveLength(1);
  });

  test("is asked for once, not after every answer", async () => {
    serverNamesIt("Cheese");
    ask.answerWith(answer("One"));
    await type("First");
    await titleWasAskedFor();
    ask.answerWith(answer("Two"));
    await type("Second");
    await settled();

    expect(titleCalls()).toHaveLength(1);
  });

  test("waits for the first answer that worked", async () => {
    ask.answerWith([errorEvent("upstream")]);
    await type("First");
    await settled();
    expect(titleCalls()).toHaveLength(0);

    serverNamesIt("Second try");
    ask.answerWith(answer("Two"));
    await type("Second");

    await vi.waitFor(() => expect(titles()).toEqual(["Second try"]));
  });

  test("leaves the first words of the question when it fails", async () => {
    ask.server.answerOnceWith({
      path: "/api/agent/title",
      status: 502,
      body: { success: false, error: "No title was written" },
    });
    ask.answerWith(answer("One"));

    await type("How do I age cheese?");
    await titleWasAskedFor();
    await settled();

    expect(titles()).toEqual(["How do I age cheese?"]);
  });

  test("sends at most 1,000 characters of each and never half an emoji", async () => {
    ask.answerWith(answer(`${"a".repeat(999)}🧀 more`));

    await type(`${"q".repeat(1200)}`);
    await titleWasAskedFor();

    expect(titleCalls().map(({ body }) => body)).toEqual([
      { question: "q".repeat(1000), answer: "a".repeat(999) },
    ]);
  });
});

describe("the first words of the question as a title", () => {
  test.each([
    ["a long link", `https://example.com/${"path/".repeat(60)}`],
    ["many emoji", `a${"🧀".repeat(150)}`],
  ])("fit in the rename field, %s", async (_, question) => {
    ask.answerWith(answer("One"));

    await type(question);

    const [title] = titles();
    expect(title?.length).toBeLessThanOrEqual(SESSION_TITLE_MAX_LENGTH);
    expect(title?.isWellFormed()).toBe(true);
    expect(title).not.toBe("");
  });
});

describe("searching", () => {
  test("a word with a letter the index knows as a mark finds its chat", async () => {
    ask.answerWith(answer("One"));
    await type("What does a\u19b0b mean?");

    expect(chats("a\u19b0b")).toHaveLength(1);
    expect(chats("x\u19b0y")).toEqual([]);
  });
});

describe("another user signing in", () => {
  test("makes the Ask window read its list again", async () => {
    ask.answerWith(answer("One"));
    await type("Ann's");
    const told = () =>
      ask.windows.argsSentTo({ window: "ask", channel: "ask:chats-changed" })
        .length;
    const before = told();
    ask.user.current = bob;

    ask.askService.userChanged();

    expect(told()).toBe(before + 1);
    expect(chats()).toEqual([]);
    expect(ask.lastState()).toMatchObject({ thread: [], chat: null });
  });

  test("while a chat is being opened keeps it closed", async () => {
    ask.answerWith(answer("One"));
    await type("Ann's");
    const chatId = lastChatId();
    ask.askService.newChat();
    const db = new Database(file);
    db.prepare("UPDATE ask_chats SET model = 'no longer offered'").run();
    db.close();

    const opening = ask.askService.reopenChat({ chatId });
    ask.user.current = bob;
    ask.askService.userChanged();

    expect((await opening).success).toBe(false);
    expect(ask.lastState()).toMatchObject({ thread: [], chat: null });
  });
});

describe("renaming a chat", () => {
  test("wins over a title that arrives later", async () => {
    let reply = () => {};
    const held = new Promise<void>((resolve) => {
      reply = resolve;
    });
    const { fetch } = ask.server;
    ask.server.fetch = async (input, init) => {
      if (input.endsWith("/api/agent/title")) await held;
      return fetch(input, init);
    };
    serverNamesIt("Haiku's title");
    ask.answerWith(answer("One"));
    await type("Question");
    await settled();
    ask.askService.renameChat({ chatId: lastChatId(), title: "Mine" });
    expect(titleCalls()).toHaveLength(0);
    reply();
    await titleWasAskedFor();
    await settled();

    expect(titles()).toEqual(["Mine"]);
    expect(chats("question")).toHaveLength(1);
    expect(chats("mine")).toHaveLength(1);
  });

  test("does not move the chat up the list", async () => {
    ask.answerWith(answer("One"));
    await type("Older");
    const older = lastChatId();
    ask.askService.newChat();
    ask.answerWith(answer("Two"));
    await type("Newer");

    ask.askService.renameChat({ chatId: older, title: "Renamed" });

    expect(titles()).toEqual(["Newer", "Renamed"]);
  });

  test("leaves another user's chat alone", async () => {
    ask.answerWith(answer("One"));
    await type("Ann's");
    const chatId = lastChatId();
    ask.user.current = bob;

    expect(ask.askService.renameChat({ chatId, title: "Bob's" }).success).toBe(
      false,
    );
    expect(ask.askService.deleteChat({ chatId }).success).toBe(false);
    expect(chats()).toEqual([]);
    ask.user.current = {
      kind: "signedIn",
      sessionUuid: "ann-session",
      profile: { uid: "ann" },
    };
    expect(titles()).toEqual(["Ann's"]);
  });
});

describe("deleting a chat", () => {
  test("made while recording leaves the recording and its other chat", async () => {
    const sessionId = startRecording();
    ask.repositories.conversations.record.transcript({
      sessionId,
      stream: "them",
      text: "RECORDINGWORD is what they said",
    });
    ask.answerWith(answer("Kept"));
    await type("Other chat");
    ask.askService.newChat();
    const before = rowsPerTable();
    ask.screen.result = Buffer.from("SCREENMARKER".repeat(20)).toString(
      "base64",
    );
    ask.answerWith([
      toolCallEvent({
        before: [],
        calls: [
          {
            id: "toolu_1",
            name: "search_conversations",
            input: { query: "ZEBRAWORD" },
          },
        ],
      }),
    ]);
    ask.answerWith(answer("The answer has ZEBRAWORD in it"));
    await type("Tell me about ZEBRAWORD", { withScreen: true });
    await titleWasAskedFor(2);
    expect(rowsPerTable()).not.toEqual(before);
    const image = Buffer.from("SCREENMARKER".repeat(3)).toString("base64");
    expect(filesHolding("ZEBRAWORD")).not.toEqual([]);
    expect(filesHolding(image)).not.toEqual([]);

    const outcome = ask.askService.deleteChat({ chatId: lastChatId() });

    expect(outcome).toEqual({ success: true });
    expect(rowsPerTable()).toEqual(before);
    expect(titles()).toEqual(["Other chat"]);
    expect(filesHolding("ZEBRAWORD")).toEqual([]);
    expect(filesHolding("zebraword")).toEqual([]);
    expect(filesHolding(image)).toEqual([]);
    expect(filesHolding("RECORDINGWORD")).not.toEqual([]);
  });

  test("from the dashboard wipes its text from the files too", async () => {
    ask.answerWith(answer("The answer has ZEBRAWORD in it"));
    await type("Tell me about ZEBRAWORD");
    await titleWasAskedFor();
    const sessionId = ask.repositories.askChats.get(lastChatId())?.sessionId;
    if (sessionId === undefined) throw new Error("no conversation was kept");
    expect(filesHolding("ZEBRAWORD")).not.toEqual([]);

    ask.repositories.conversations.forUser("ann").remove(sessionId);

    expect(filesHolding("ZEBRAWORD")).toEqual([]);
    expect(filesHolding("zebraword")).toEqual([]);
  });

  test("typed outside a recording leaves nothing behind", async () => {
    const empty = rowsPerTable();
    ask.answerWith(answer("One"));
    await type("Question");

    ask.askService.deleteChat({ chatId: lastChatId() });

    expect(rowsPerTable()).toEqual(empty);
    expect(ask.lastState()).toMatchObject({ thread: [], chat: null });
  });

  test("while its answer streams stops the answer and writes nothing more", async () => {
    const empty = rowsPerTable();
    ask.server.answerAgentWith({ chunks: [textEvent("Half")], end: "hold" });
    const sending = type("Tell me a story");
    await vi.waitFor(() => expect(ask.answerText()).toBe("Half"));

    ask.askService.deleteChat({ chatId: lastChatId() });
    await sending;
    await settled();

    expect(rowsPerTable()).toEqual(empty);
    expect(ask.lastState().thread).toEqual([]);
  });

  test("before its title arrives does not bring it back", async () => {
    serverNamesIt("Too late");
    ask.answerWith(answer("One"));
    await type("Question");

    ask.askService.deleteChat({ chatId: lastChatId() });
    await titleWasAskedFor();
    await settled();

    expect(chats()).toEqual([]);
  });

  test("leaves the open chat alone when it is another one", async () => {
    ask.answerWith(answer("One"));
    await type("Older");
    const older = lastChatId();
    ask.askService.newChat();
    ask.answerWith(answer("Two"));
    await type("Open now");

    ask.askService.deleteChat({ chatId: older });

    expect(ask.lastState().thread).toHaveLength(1);
    ask.answerWith(answer("Three"));
    await type("And then?");
    expect(ask.lastSent().messages).toHaveLength(3);
  });
});
