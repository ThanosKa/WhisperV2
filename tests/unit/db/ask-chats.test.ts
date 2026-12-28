import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import {
  createAskChats,
  type AskChatMessage,
  type AskChats,
} from "@/main/db/ask-chats";
import { AskChatIdSchema } from "@/shared/ask-thread";
import { createConversations } from "@/main/db/conversations";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";

let db: Database.Database;
let chats: AskChats;
let sessionId: SessionId;

beforeEach(() => {
  db = openDatabase({ path: ":memory:" });
  chats = createAskChats({ db, now: () => 1_000 });
  sessionId = SessionIdSchema.parse("session-1");
  db.prepare(
    "INSERT INTO sessions (id, uid, title, session_type, started_at) VALUES (?, 'ann', 'Call', 'listen', 1)",
  ).run(sessionId);
});

afterEach(() => {
  db.close();
});

const start = () =>
  chats.start({
    sessionId,
    title: "Chat",
    intent: null,
    model: "claude-sonnet-5-6",
    effort: "medium",
    promptVersion: "ask-v1",
  });

const question: AskChatMessage = {
  role: "user",
  content: [
    { type: "text", text: "Transcript so far:\nThem: Το budget είναι 40K €" },
    { type: "text", text: "What did they say about the budget?" },
  ],
};

const answer: AskChatMessage = {
  role: "assistant",
  content: [
    { signature: "EqQBCkYIBxgCKkB+/sig==", thinking: "", type: "thinking" },
    {
      type: "tool_use",
      input: { query: "budget Q3", z: null, a: [1, 2.5, "ä"] },
      name: "search_conversations",
      id: "toolu_01",
    },
  ],
};

const toolResult: AskChatMessage = {
  role: "user",
  content: [
    {
      type: "tool_result",
      tool_use_id: "toolu_01",
      content: [{ type: "text", text: "[]" }],
    },
  ],
};

describe("an Ask chat", () => {
  test("keeps the model, effort and prompt version it started with", () => {
    const chat = start();

    expect(chats.get(chat.id)).toEqual({
      id: chat.id,
      sessionId,
      title: "Chat",
      model: "claude-sonnet-5-6",
      effort: "medium",
      promptVersion: "ask-v1",
      intent: null,
      instructions: null,
      containerId: null,
      heard: { listenSessionId: null, lines: 0 },
      createdAt: 1_000,
      lastActivityAt: 1_000,
    });
  });

  test("reads every message back byte-identical, in the order appended", () => {
    const chat = start();
    for (const message of [question, answer, toolResult]) {
      chats.append({ chatId: chat.id, message });
    }

    const stored = chats.messages(chat.id);

    expect(stored).toEqual([question, answer, toolResult]);
    expect(JSON.stringify(stored)).toBe(
      JSON.stringify([question, answer, toolResult]),
    );
  });

  test("keeps a plain string message as a string", () => {
    const chat = start();
    chats.append({ chatId: chat.id, message: { role: "user", content: "Hi" } });

    expect(chats.messages(chat.id)).toEqual([{ role: "user", content: "Hi" }]);
  });

  test("appending never changes what is already stored", () => {
    const chat = start();
    chats.append({ chatId: chat.id, message: question });
    const before = JSON.stringify(chats.messages(chat.id));

    chats.append({ chatId: chat.id, message: answer });

    expect(JSON.stringify(chats.messages(chat.id).slice(0, 1))).toBe(before);
  });

  test("a stored message cannot be edited", () => {
    const chat = start();
    chats.append({ chatId: chat.id, message: question });

    expect(() =>
      db.prepare("UPDATE ask_chat_messages SET content_json = '[]'").run(),
    ).toThrow(/append-only/);
    expect(chats.messages(chat.id)).toEqual([question]);
  });

  test("keeps two chats of one conversation apart", () => {
    const first = start();
    const second = start();
    chats.append({ chatId: first.id, message: question });
    chats.append({ chatId: second.id, message: toolResult });

    expect(chats.messages(first.id)).toEqual([question]);
    expect(chats.messages(second.id)).toEqual([toolResult]);
  });

  test("refuses a message for a chat that was never started", () => {
    const chatId = AskChatIdSchema.parse("never-started");

    expect(() => chats.append({ chatId, message: question })).toThrow();
    expect(chats.messages(chatId)).toEqual([]);
  });

  test("a question keeps the effort it was asked with, and an unknown one is dropped", () => {
    const chat = start();
    const harder: AskChatMessage = { ...question, effort: "high" };
    chats.append({ chatId: chat.id, message: question });
    chats.append({ chatId: chat.id, message: harder });
    expect(chats.messages(chat.id)).toEqual([question, harder]);

    db.prepare(
      "INSERT INTO ask_chat_messages (chat_id, seq, role, content_json, effort, created_at) VALUES (?, 3, 'user', ?, 'endless', 1)",
    ).run(chat.id, JSON.stringify(question.content));
    expect(chats.messages(chat.id)).toEqual([question, harder, question]);
  });

  test("sends from the latest compaction on, and keeps the whole log", () => {
    const chat = start();
    const compaction: AskChatMessage = {
      role: "assistant",
      content: [{ type: "compaction", content: "Summary", signature: "c1" }],
    };
    const next: AskChatMessage = { role: "user", content: "And then?" };
    for (const message of [question, answer, toolResult, compaction, next]) {
      chats.append({ chatId: chat.id, message });
    }

    expect(chats.toSend(chat.id)).toEqual([compaction, next]);
    expect(chats.messages(chat.id)).toHaveLength(5);
  });

  test("sends everything before any compaction", () => {
    const chat = start();
    chats.append({ chatId: chat.id, message: question });
    chats.append({ chatId: chat.id, message: answer });

    expect(chats.toSend(chat.id)).toEqual([question, answer]);
  });

  test("rewinding to a question drops it and everything after it", () => {
    const chat = start();
    const other = start();
    chats.append({ chatId: other.id, message: question });
    for (const words of ["One", "Two", "Three"]) {
      chats.startTurn({ chatId: chat.id, question: words });
      chats.append({
        chatId: chat.id,
        message: { role: "user", content: words },
      });
      chats.append({ chatId: chat.id, message: answer });
    }

    chats.rewind({ chatId: chat.id, number: 2 });

    expect(chats.messages(chat.id)).toEqual([
      { role: "user", content: "One" },
      answer,
    ]);
    expect(chats.messages(other.id)).toEqual([question]);

    chats.rewind({ chatId: chat.id, number: 9 });

    expect(chats.messages(chat.id)).toHaveLength(2);
  });

  test("goes when its conversation is removed", () => {
    const chat = start();
    chats.append({ chatId: chat.id, message: question });

    createConversations({ db }).forUser("ann").remove(sessionId);

    expect(chats.get(chat.id)).toBeNull();
    expect(chats.messages(chat.id)).toEqual([]);
  });
});
