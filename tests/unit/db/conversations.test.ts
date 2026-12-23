import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type Database from "better-sqlite3";
import { z } from "zod";
import { openDatabase } from "@/main/db/database";
import {
  createConversations,
  type Conversations,
} from "@/main/db/conversations";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";

const NOW = 10_000;

let db: Database.Database;
let conversations: Conversations;

beforeEach(() => {
  db = openDatabase({ path: ":memory:" });
  conversations = createConversations({ db, now: () => NOW });
});

afterEach(() => {
  db.close();
});

const seed = ({
  id,
  uid = "ann",
  type = "listen",
  title = id,
  startedAt,
  endedAt = null,
}: {
  id: string;
  uid?: string;
  type?: "ask" | "listen";
  title?: string;
  startedAt: number;
  endedAt?: number | null;
}): SessionId => {
  db.prepare(
    "INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(id, uid, title, type, startedAt, endedAt, startedAt);
  return SessionIdSchema.parse(id);
};

const summaryOf = ({
  sessionId,
  tldr,
  text,
}: {
  sessionId: SessionId;
  tldr: string;
  text: string;
}) =>
  conversations.record.summary({
    sessionId,
    tldr,
    text,
    bullet_json: "[]",
    action_json: "[]",
  });

const insight = { summary: ["said"], actions: [], followUps: [], sections: [] };

const fill = (sessionId: SessionId) => {
  conversations.record.transcript({ sessionId, stream: "me", text: "words" });
  conversations.record.askTurn({ sessionId, role: "user", content: "why" });
  summaryOf({ sessionId, tldr: "short", text: "long" });
  conversations.record.insights({
    sessionId,
    analysisRound: 1,
    payload: insight,
  });
};

const CountSchema = z.object({ n: z.number() });

const rowsOf = (sessionId: SessionId) =>
  [
    "sessions",
    "transcripts",
    "ai_messages",
    "summaries",
    "session_insights",
  ].filter(
    (table) =>
      CountSchema.parse(
        db
          .prepare(
            `SELECT COUNT(*) AS n FROM ${table} WHERE ${table === "sessions" ? "id" : "session_id"} = ?`,
          )
          .get(sessionId),
      ).n > 0,
  );

const RowSchema = z.record(z.string(), z.unknown());

const everyRow = () =>
  db
    .prepare(
      "SELECT name FROM pragma_table_list WHERE schema = 'main' AND type IN ('table', 'virtual') AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .pluck()
    .all()
    .map((table) => z.string().parse(table))
    .flatMap((table) =>
      z
        .array(RowSchema)
        .parse(db.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all())
        .map((row) => ({ table, row })),
    );

describe("recording a conversation", () => {
  test("what is recorded reads back by session", () => {
    const sessionId = seed({ id: "s1", startedAt: 1 });
    fill(sessionId);
    summaryOf({ sessionId, tldr: "newer", text: "longer" });

    const rows = conversations.of(sessionId);
    expect(rows.transcripts()).toMatchObject([
      { speaker: "Me", text: "words" },
    ]);
    expect(rows.askTurns()).toMatchObject([
      { role: "user", content: "why", model: "unknown" },
    ]);
    expect(rows.summary()).toMatchObject({ tldr: "newer", text: "longer" });
    expect(rows.insights()).toMatchObject([
      { analysis_round: 1, payload: insight },
    ]);
    expect(
      conversations.of(SessionIdSchema.parse("none")).summary(),
    ).toBeNull();
  });

  test("a transcript line keeps the stored speaker Me for the me stream and Them for the them stream", () => {
    const sessionId = seed({ id: "s1", startedAt: 1 });
    conversations.record.transcript({ sessionId, stream: "me", text: "mine" });
    conversations.record.transcript({
      sessionId,
      stream: "them",
      text: "theirs",
    });

    expect(conversations.of(sessionId).transcripts()).toMatchObject([
      { speaker: "Me", text: "mine" },
      { speaker: "Them", text: "theirs" },
    ]);
  });
});

describe("a user's conversations", () => {
  test("list and page return only that user's sessions, newest first", () => {
    seed({ id: "l1", startedAt: 1 });
    seed({ id: "a1", type: "ask", startedAt: 2 });
    seed({ id: "l2", startedAt: 3 });
    seed({ id: "l3", startedAt: 4 });
    seed({ id: "bob", uid: "bob", startedAt: 5 });
    const ann = conversations.forUser("ann");

    expect(ann.list().map((row) => row.id)).toEqual(["l3", "l2", "a1", "l1"]);
    expect(ann.list({ type: "ask" }).map((row) => row.id)).toEqual(["a1"]);
    expect(ann.page({ type: "listen", limit: 2, offset: 0 })).toMatchObject({
      items: [{ id: "l3" }, { id: "l2" }],
      nextOffset: 2,
      total: 3,
    });
    expect(ann.page({ type: "listen", limit: 2, offset: 2 })).toMatchObject({
      items: [{ id: "l1" }],
      nextOffset: null,
      total: 3,
    });
  });

  test("search by title ignores case in Greek and needs a query", () => {
    seed({ id: "g", title: "Σύσκεψη ομάδας", startedAt: 1 });
    seed({ id: "x", title: "Standup", startedAt: 2 });
    seed({ id: "b", uid: "bob", title: "σύσκεψη", startedAt: 3 });
    const ann = conversations.forUser("ann");

    expect(
      ann.search({ q: " ΣΎΣΚΕΨΗ ", scope: "title", limit: 10, offset: 0 }),
    ).toMatchObject({ items: [{ id: "g" }], total: 1, nextOffset: null });
    expect(
      ann.search({ q: "", scope: "title", limit: 10, offset: 0 }).items,
    ).toEqual([]);
  });

  test("search in everything matches a listen session's summary, not an ask session's", () => {
    const listen = seed({ id: "l", title: "Call", startedAt: 1 });
    const ask = seed({ id: "a", type: "ask", title: "Question", startedAt: 2 });
    summaryOf({ sessionId: listen, tldr: "budget review", text: "" });
    summaryOf({ sessionId: ask, tldr: "budget review", text: "" });
    const ann = conversations.forUser("ann");

    expect(
      ann
        .search({ q: "BUDGET", scope: "all", limit: 10, offset: 0 })
        .items.map((row) => row.id),
    ).toEqual(["l"]);
    expect(
      ann.search({ q: "", scope: "all", limit: 1, offset: 0 }),
    ).toMatchObject({ items: [{ id: "a" }], nextOffset: 1, total: 2 });
  });

  test("stats add up listen time, the live session to now, one left open to its last line, and the user's own questions", () => {
    seed({ id: "done", startedAt: 100, endedAt: 160 });
    const live = seed({ id: "live", startedAt: NOW - 30 });
    const leftOpen = seed({ id: "left-open", startedAt: 1_000 });
    db.prepare(
      "INSERT INTO transcripts (id, session_id, start_at, speaker, text, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run("last-line", leftOpen, 1_040, "Me", "bye", 1_040);
    seed({ id: "left-open-silent", startedAt: 2_000 });
    seed({ id: "never", startedAt: 0, endedAt: 50 });
    const ask = seed({ id: "ask", type: "ask", startedAt: 1, endedAt: 9_000 });
    const bob = seed({ id: "bob", uid: "bob", startedAt: 1, endedAt: 500 });
    conversations.record.askTurn({
      sessionId: ask,
      role: "user",
      content: "q1",
    });
    conversations.record.askTurn({
      sessionId: ask,
      role: "assistant",
      content: "a1",
    });
    conversations.record.askTurn({
      sessionId: bob,
      role: "user",
      content: "q2",
    });

    expect(conversations.forUser("ann").stats({ liveSessionId: live })).toEqual(
      {
        totalMeetingSeconds: 130,
        totalQuestions: 1,
      },
    );
    expect(
      conversations.forUser("carl").stats({ liveSessionId: null }),
    ).toEqual({
      totalMeetingSeconds: 0,
      totalQuestions: 0,
    });
  });

  test("details show everything recorded, with live insights only while the session runs", () => {
    const open = seed({ id: "open", startedAt: 1 });
    const ended = seed({ id: "ended", startedAt: 1, endedAt: 2 });
    fill(open);
    fill(ended);
    const ann = conversations.forUser("ann");

    expect(ann.details(open)).toMatchObject({
      session: { id: "open" },
      transcripts: [{ text: "words" }],
      ai_messages: [{ content: "why" }],
      summary: { tldr: "short" },
      insights: [{ analysis_round: 1 }],
    });
    expect(ann.details(ended)?.insights).toBeNull();
    expect(ann.details(SessionIdSchema.parse("none"))).toBeNull();
  });

  test("another user's conversation cannot be read, renamed or removed", () => {
    const sessionId = seed({
      id: "bob",
      uid: "bob",
      title: "Bob's",
      startedAt: 1,
    });
    fill(sessionId);
    const ann = conversations.forUser("ann");

    expect(ann.details(sessionId)).toBeNull();
    expect(ann.rename({ sessionId, title: "Mine" })).toBeNull();
    expect(ann.remove(sessionId)).toBeNull();
    expect(conversations.forUser("bob").details(sessionId)?.session.title).toBe(
      "Bob's",
    );
    expect(rowsOf(sessionId)).toHaveLength(5);
  });

  test("renaming changes the owner's title", () => {
    const sessionId = seed({ id: "s", title: "Old", startedAt: 1 });
    const ann = conversations.forUser("ann");

    expect(ann.rename({ sessionId, title: "New" })).toEqual({ changes: 1 });
    expect(ann.details(sessionId)?.session.title).toBe("New");
  });

  test("removing a conversation removes everything it recorded, insights included, and nothing else (B09)", () => {
    db.exec(
      "INSERT INTO preset_append_overrides (preset_id, uid, append_text) VALUES ('sales', 'ann', 'Ask about the budget.')",
    );
    const sessionId = seed({ id: "removed", title: "Removed", startedAt: 1 });
    fill(sessionId);
    fill(seed({ id: "kept", startedAt: 2 }));
    fill(seed({ id: "bob", uid: "bob", startedAt: 3 }));
    const expected = everyRow().filter(
      ({ table, row }) =>
        (table === "sessions" ? row.id : row.session_id) !== sessionId,
    );

    expect(conversations.forUser("ann").remove(sessionId)).toEqual({
      success: true,
    });
    expect(everyRow()).toEqual(expected);
  });
});
