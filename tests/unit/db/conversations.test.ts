import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type Database from "better-sqlite3";
import { z } from "zod";
import { openDatabase } from "@/main/db/database";
import {
  createConversations,
  type Conversations,
} from "@/main/db/conversations";
import { createLogger } from "@/main/logger/logger";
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
  test("the list holds only that user's sessions, newest first", () => {
    seed({ id: "l1", startedAt: 1 });
    seed({ id: "a1", type: "ask", startedAt: 2 });
    seed({ id: "l2", startedAt: 3 });
    seed({ id: "bob", uid: "bob", startedAt: 5 });

    expect(
      conversations
        .forUser("ann")
        .list()
        .map((row) => row.id),
    ).toEqual(["l2", "a1", "l1"]);
    expect(conversations.forUser("carl").list()).toEqual([]);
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

  test("only another user's conversation is logged as blocked, with short user ids, and not a missing one", () => {
    const lines: string[] = [];
    const watched = createConversations({
      db,
      log: createLogger({
        level: "info",
        pretty: false,
        destination: { write: (line) => lines.push(line) },
      }),
    });
    const sessionId = seed({
      id: "b1",
      uid: "bob-0123456789",
      startedAt: 1,
    });
    const ann = watched.forUser("ann-0123456789");

    ann.remove(SessionIdSchema.parse("nope"));
    expect(lines).toEqual([]);

    ann.details(sessionId);
    ann.rename({ sessionId, title: "Mine" });
    ann.remove(sessionId);
    expect(lines.map((line): unknown => JSON.parse(line))).toMatchObject(
      ["details", "rename", "remove"].map((action) => ({
        msg: "Conversation of another user blocked",
        sessionId: "b1",
        sessionOwner: "bob-0123...",
        currentUid: "ann-0123...",
        action,
      })),
    );
    expect(lines.join()).not.toContain("0123456789");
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
