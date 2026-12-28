import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import { createConversations } from "@/main/db/conversations";
import { PERSONALIZATION_LIMIT } from "@/shared/preset";
import { dashboardFixture } from "@/tests/break-ui/dashboard/fixture";
import {
  isRealAppData,
  main,
  seedDatabase,
} from "@/tests/break-ui/dashboard/seed";

const NOW = 1_900_000_000;
const UID = "made-up-user";

let db: Database.Database;

beforeEach(() => {
  db = openDatabase({ path: ":memory:" });
});

afterEach(() => {
  db.close();
});

const seedWorst = () => {
  const fixture = dashboardFixture({ dataSet: "worst", uid: UID, now: NOW });
  seedDatabase({ db, fixture, now: NOW });
  return fixture;
};

const TABLES = [
  "sessions",
  "transcripts",
  "ai_messages",
  "summaries",
  "session_insights",
  "ask_chats",
  "ask_chat_turns",
  "ask_chat_messages",
  "preset_append_overrides",
] as const;

const rowCounts = () =>
  TABLES.map((table) =>
    db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get(),
  );

describe("seedDatabase", () => {
  test("the app reads back every seeded conversation", () => {
    const { conversations } = seedWorst();
    const stored = createConversations({ db }).forUser(UID);

    for (const { session, content } of conversations) {
      const details = stored.details(session.id);
      expect(details?.session.title).toBe(session.title);
      expect(details?.transcripts).toHaveLength(content.transcripts.length);
      expect(details?.ai_messages.map((message) => message.content)).toEqual(
        content.ai_messages.map((message) => message.content),
      );
    }
  });

  test("a second run leaves the same rows", () => {
    seedWorst();
    const once = rowCounts();
    seedWorst();
    expect(rowCounts()).toEqual(once);
  });

  test("keeps the user's own conversations and preset texts", () => {
    db.prepare(
      "INSERT INTO sessions (id, uid, title, session_type) VALUES ('mine', ?, 'Mine', 'ask')",
    ).run(UID);
    db.prepare(
      "INSERT INTO preset_append_overrides (preset_id, uid, append_text) VALUES ('school', ?, 'My own text')",
    ).run(UID);

    seedWorst();

    expect(
      db.prepare("SELECT title FROM sessions WHERE id = 'mine'").pluck().get(),
    ).toBe("Mine");
    expect(
      db
        .prepare(
          "SELECT append_text FROM preset_append_overrides WHERE preset_id = 'school'",
        )
        .pluck()
        .get(),
    ).toBe("My own text");
  });

  test("refuses a database of another version", () => {
    db.pragma("user_version = 1");
    expect(seedWorst).toThrow("has version 1");
  });
});

describe("the seed command", () => {
  let folder: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "seed-dashboard-"));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true });
  });

  test("refuses to run without a path or a user", () => {
    expect(() => main({ args: [] })).toThrow("--db <path");
    expect(() => main({ args: ["--user", UID] })).toThrow("--db <path");
    expect(() => main({ args: ["--db", join(folder, "whisper.db")] })).toThrow(
      "--user <account id>",
    );
  });

  test("never creates a database", () => {
    expect(() =>
      main({ args: ["--db", join(folder, "whisper.db"), "--user", UID] }),
    ).toThrow("No database at");
  });

  test("knows the installed app's own folder", () => {
    const support = join(homedir(), "Library/Application Support");
    expect(isRealAppData(join(support, "Whisper", "whisper.db"))).toBe(true);
    expect(isRealAppData(join(support, "whisper", "copy", "a.db"))).toBe(true);
    expect(isRealAppData(join(folder, "whisper.db"))).toBe(false);
  });
});

test("the longest preset text is exactly at the limit", () => {
  const { presetTexts } = dashboardFixture({
    dataSet: "worst",
    uid: UID,
    now: NOW,
  });
  expect(presetTexts.meetings).toHaveLength(PERSONALIZATION_LIMIT);
});
