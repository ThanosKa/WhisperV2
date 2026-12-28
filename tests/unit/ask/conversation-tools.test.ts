import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type Database from "better-sqlite3";
import { z } from "zod";
import { openDatabase } from "@/main/db/database";
import { createAskChats, type AskChats } from "@/main/db/ask-chats";
import {
  createConversations,
  type Conversations,
} from "@/main/db/conversations";
import {
  READ_PAGE_CHARS,
  SEARCH_HIT_LIMIT,
  createConversationTools,
  type ConversationTools,
} from "@/main/ask/conversation-tools";
import type { AskChatId } from "@/shared/ask-thread";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";

let db: Database.Database;
let conversations: Conversations;
let askChats: AskChats;
let tools: ConversationTools;

beforeEach(() => {
  db = openDatabase({ path: ":memory:" });
  conversations = createConversations({ db, now: () => 50 });
  askChats = createAskChats({ db });
  tools = createConversationTools({ conversations, askChats, uid: "ann" });
});

afterEach(() => {
  db.close();
});

const seed = ({
  id,
  uid = "ann",
  type = "listen",
  title = id,
  startedAt = 1_765_000_000,
}: {
  id: string;
  uid?: string;
  type?: "ask" | "listen";
  title?: string;
  startedAt?: number;
}): SessionId => {
  db.prepare(
    "INSERT INTO sessions (id, uid, title, session_type, started_at) VALUES (?, ?, ?, ?, ?)",
  ).run(id, uid, title, type, startedAt);
  return SessionIdSchema.parse(id);
};

const say = (sessionId: SessionId, text: string) =>
  conversations.record.transcript({ sessionId, stream: "them", text });

const SearchResultSchema = z.object({
  total: z.object({ ask: z.number(), listen: z.number() }),
  matched: z.number(),
  conversations: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      date: z.string(),
      type: z.enum(["listen", "ask"]),
      snippet: z.string().optional(),
    }),
  ),
});

const searchResult = ({
  query,
  currentChatId = null,
}: {
  query: string;
  currentChatId?: AskChatId | null;
}) => {
  const outcome = tools.run({
    name: "search_conversations",
    input: { query },
    currentChatId,
  });
  expect(outcome.isError).toBe(false);
  return SearchResultSchema.parse(JSON.parse(outcome.content));
};

const searchFor = (query: string) => searchResult({ query }).conversations;

describe("search_conversations", () => {
  test("finds a conversation by a word said in its transcript", () => {
    const call = seed({ id: "call", title: "Weekly sync" });
    seed({ id: "other", title: "Lunch plans" });
    say(call, "We agreed the Q3 budget is forty thousand.");

    expect(searchFor("budget")).toEqual([
      {
        id: "call",
        title: "Weekly sync",
        date: "2025-12-06T05:46:40.000Z",
        type: "listen",
        snippet: "We agreed the Q3 budget is forty thousand.",
      },
    ]);
  });

  test("finds Ask questions and answers, summaries and titles", () => {
    const ask = seed({ id: "ask", type: "ask" });
    conversations.record.askTurn({
      sessionId: ask,
      role: "user",
      content: "How do I renew the passport?",
    });
    const summarized = seed({ id: "summarized" });
    conversations.record.summary({
      sessionId: summarized,
      tldr: "Passport office visit planned",
      text: "",
      bullet_json: "[]",
      action_json: "[]",
    });
    seed({ id: "titled", title: "Passport photos" });

    expect(
      searchFor("PASSPORT")
        .map((hit) => hit.id)
        .toSorted(),
    ).toEqual(["ask", "summarized", "titled"]);
  });

  test("ignores accents and case in Greek", () => {
    const call = seed({ id: "call" });
    say(call, "Η Συνάντηση με τον πελάτη πήγε καλά");

    expect(searchFor("συναντηση").map((hit) => hit.id)).toEqual(["call"]);
  });

  test("never returns the Ask conversation of the current chat", () => {
    const current = seed({ id: "current", type: "ask" });
    const past = seed({ id: "past", startedAt: 1 });
    say(current, "The launch date moved.");
    say(past, "The launch date is in March.");
    const chat = askChats.start({
      sessionId: current,
      title: "Chat",
      intent: null,
      model: "m",
      effort: "low",
      promptVersion: "ask-v1",
    });

    expect(
      searchResult({ query: "launch", currentChatId: chat.id }).conversations,
    ).toEqual([
      expect.objectContaining({ id: "past" }),
    ]);
  });

  test("still finds the Listen session the current chat was asked in", () => {
    const call = seed({ id: "call" });
    conversations.record.askTurn({
      sessionId: call,
      role: "user",
      content: "What did they say about the budget?",
      model: "m",
    });
    const chat = askChats.start({
      sessionId: call,
      title: "Chat",
      intent: null,
      model: "m",
      effort: "low",
      promptVersion: "ask-v1",
    });

    expect(
      searchResult({ query: "budget", currentChatId: chat.id }).conversations,
    ).toEqual([
      expect.objectContaining({ id: "call", type: "listen" }),
    ]);
  });

  test("never returns another user's conversations", () => {
    say(seed({ id: "theirs", uid: "bob" }), "secret budget");

    expect(searchFor("budget")).toEqual([]);
  });

  test("ranks conversations matching more keywords first", () => {
    const one = seed({ id: "one", startedAt: 2 });
    const both = seed({ id: "both", startedAt: 1 });
    say(one, "the budget");
    say(both, "the budget for the launch");

    expect(searchFor("launch budget").map((hit) => hit.id)).toEqual([
      "both",
      "one",
    ]);
  });

  test("cuts a long line to a snippet around the match", () => {
    const call = seed({ id: "call" });
    say(call, `${"a".repeat(500)} budget ${"b".repeat(500)}`);

    const [hit] = searchFor("budget");

    expect(hit?.snippet).toMatch(/^….*budget.*…$/);
    expect(hit?.snippet?.length).toBeLessThan(300);
  });

  test("counts every saved chat and call, also when no keyword matches", () => {
    for (let i = 0; i < 28; i++) seed({ id: `ask-${i}`, type: "ask" });
    for (let i = 0; i < 3; i++) seed({ id: `call-${i}` });
    seed({ id: "theirs", uid: "bob" });

    expect(searchResult({ query: "zebra" })).toEqual({
      total: { ask: 28, listen: 3 },
      matched: 0,
      conversations: [],
    });
  });

  test("says how many matched when it returns only the first ones", () => {
    for (let i = 0; i < 12; i++) say(seed({ id: `call-${i}` }), "the budget");

    const result = searchResult({ query: "budget" });

    expect(result.matched).toBe(12);
    expect(result.conversations).toHaveLength(SEARCH_HIT_LIMIT);
  });

  test("lists the newest conversations for an empty query, without the current chat", () => {
    for (let i = 0; i < 10; i++) seed({ id: `call-${i}`, startedAt: 100 + i });
    const current = seed({ id: "current", type: "ask", startedAt: 999 });
    const chat = askChats.start({
      sessionId: current,
      title: "Chat",
      intent: null,
      model: "m",
      effort: "low",
      promptVersion: "ask-v1",
    });

    const result = searchResult({ query: " ", currentChatId: chat.id });

    expect(result.total).toEqual({ ask: 1, listen: 10 });
    expect(result.matched).toBe(10);
    expect(result.conversations.map((hit) => hit.id)).toEqual(
      [9, 8, 7, 6, 5, 4, 3, 2].map((i) => `call-${i}`),
    );
    expect(result.conversations[0]).not.toHaveProperty("snippet");
  });
});

describe("read_conversation", () => {
  const read = (input: unknown) =>
    tools.run({ name: "read_conversation", input, currentChatId: null });

  test("returns the summary, Ask turns and transcript", () => {
    const call = seed({ id: "call", title: "Kickoff" });
    say(call, "Hello there");
    conversations.record.askTurn({
      sessionId: call,
      role: "user",
      content: "Who spoke first?",
    });
    conversations.record.summary({
      sessionId: call,
      tldr: "Kickoff call",
      text: "Introductions",
      bullet_json: "[]",
      action_json: "[]",
    });

    const outcome = read({ id: "call" });

    expect(outcome.isError).toBe(false);
    expect(outcome.content).toContain("Title: Kickoff");
    expect(outcome.content).toContain("Kickoff call");
    expect(outcome.content).toContain("Question: Who spoke first?");
    expect(outcome.content).toContain("Them: Hello there");
    expect(outcome.content).not.toContain("[truncated");
  });

  test("caps a long conversation with a visible marker and reads on from its offset", () => {
    const call = seed({ id: "call" });
    const lines = Array.from(
      { length: 600 },
      (_, i) => `line ${i} ${"x".repeat(80)}`,
    );
    for (const line of lines) say(call, line);

    const pages = [read({ id: "call" })];
    for (;;) {
      const next = /offset (\d+) to read on/.exec(pages.at(-1)?.content ?? "");
      if (!next) break;
      pages.push(read({ id: "call", offset: Number(next[1]) }));
    }
    const [first, second] = pages;

    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page.content.length).toBeLessThan(READ_PAGE_CHARS + 200);
    }
    expect(first?.content).toMatch(
      /\[truncated: .* Call read_conversation with offset \d+ to read on\.\]$/,
    );
    expect(first?.content).not.toContain("line 599 ");
    expect(second?.content).toMatch(/^\[continued from character \d+\]/);
    const all = pages.map((page) => page.content).join("\n");
    for (const line of lines) expect(all).toContain(line);
  });

  test("does not read another user's conversation", () => {
    say(seed({ id: "theirs", uid: "bob" }), "secret");

    const outcome = read({ id: "theirs" });

    expect(outcome.isError).toBe(true);
    expect(outcome.content).not.toContain("secret");
  });

  test("reports bad input as a tool error", () => {
    expect(read({ id: 3 }).isError).toBe(true);
    expect(read({ id: "call", offset: -1 }).isError).toBe(true);
  });
});
