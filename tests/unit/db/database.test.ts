import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { z } from "zod";
import {
  BackupError,
  LATEST_VERSION,
  NewerDatabaseError,
  backupPath,
  openDatabase,
} from "@/main/db/database";
import { migrations } from "@/main/db/migrations/migrations";
import { deleteOrphanedConversationRows } from "@/main/db/migrations/003-delete-orphaned-conversation-rows";
import { dropDeadTablesAndColumns } from "@/main/db/migrations/005-drop-dead-tables-and-columns";
import { createPresetRepository } from "@/main/db/repositories/preset";
import { tableColumns } from "@/main/db/table-columns";

const FIXTURES = path.join(import.meta.dirname, "../../fixtures/db");
const releases = z
  .record(z.string(), z.string())
  .parse(
    JSON.parse(fs.readFileSync(path.join(FIXTURES, "releases.json"), "utf8")),
  );
const lastRelease = Object.keys(releases).at(-1);
const fixtures = [
  ...Array.from(new Set(Object.values(releases)), (file) => `releases/${file}`),
  "seeded-v1.7.0.sql",
  "seeded-dev-0.2.4.sql",
];

const NameSchema = z.array(z.object({ name: z.string() }).loose());

const SETTINGS_TABLES = ["permissions", "provider_settings", "shortcuts"];
const DROPPED_TABLES = [...SETTINGS_TABLES, "prompt_presets", "users"];
const DROPPED_COLUMNS = ["sync_state"];

let dir: string;
let opened: Database.Database[];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "whisper-db-"));
  opened = [];
});

afterEach(() => {
  for (const db of opened) if (db.open) db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const open = (
  file: string,
  options: Omit<Parameters<typeof openDatabase>[0], "path"> = {},
) => {
  const db = openDatabase({ path: file, ...options });
  opened.push(db);
  return db;
};

const restore = (fixture: string) => {
  const file = path.join(dir, "whisper.db");
  const db = new Database(file);
  db.exec(fs.readFileSync(path.join(FIXTURES, fixture), "utf8"));
  db.close();
  return file;
};

const readOnly = <T>(file: string, read: (db: Database.Database) => T): T => {
  const db = new Database(file, { readonly: true });
  try {
    return read(db);
  } finally {
    db.close();
  }
};

const tables = (db: Database.Database) =>
  NameSchema.parse(
    db
      .prepare(
        "SELECT name FROM pragma_table_list WHERE schema = 'main' AND type IN ('table', 'virtual') AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all(),
  ).map(({ name }) => name);

const columns = (db: Database.Database, table: string) =>
  tableColumns({ db, table }).map(({ name }) => name);

const indexes = (db: Database.Database) =>
  NameSchema.parse(
    db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL",
      )
      .all(),
  ).map(({ name }) => name);

const shape = (db: Database.Database) =>
  tables(db).flatMap((table) =>
    columns(db, table).map((column) => `${table}.${column}`),
  );

type Contents = Record<
  string,
  { select: string; count: number; checksum: string }
>;

const contents = (
  db: Database.Database,
  like?: Record<string, { select: string }>,
): Contents => {
  const selects: (readonly [table: string, select: string])[] = like
    ? Object.entries(like).map(
        ([table, { select }]) => [table, select] as const,
      )
    : tables(db).map(
        (table) =>
          [
            table,
            columns(db, table)
              .map((column) => `"${column}"`)
              .join(", "),
          ] as const,
      );
  return Object.fromEntries(
    selects.map(([table, select]) => {
      const rows = db
        .prepare(`SELECT ${select} FROM "${table}" ORDER BY rowid`)
        .raw()
        .all();
      const checksum = crypto
        .createHash("sha256")
        .update(JSON.stringify(rows))
        .digest("hex");
      return [table, { select, count: rows.length, checksum }] as const;
    }),
  );
};

const keptContents = (db: Database.Database): Contents =>
  contents(
    db,
    Object.fromEntries(
      tables(db)
        .filter((table) => !DROPPED_TABLES.includes(table))
        .map((table) => [
          table,
          {
            select: columns(db, table)
              .filter((column) => !DROPPED_COLUMNS.includes(column))
              .map((column) => `"${column}"`)
              .join(", "),
          },
        ]),
    ),
  );

type ReleaseClient = {
  connect: (file: string) => void;
  initTables: () => Promise<void>;
  cleanupEmptySessions: () => Promise<void> | void;
  close: () => void;
};

const isReleaseClient = (value: unknown): value is ReleaseClient =>
  typeof value === "object" &&
  value !== null &&
  ["connect", "initTables", "cleanupEmptySessions", "close"].every(
    (method) =>
      method in value && typeof Reflect.get(value, method) === "function",
  );

const startLastRelease = async (file: string) => {
  const client: unknown = createRequire(import.meta.url)(
    path.join(
      FIXTURES,
      "release-client",
      `${lastRelease}`,
      "src/features/common/services/sqliteClient.js",
    ),
  );
  if (!isReleaseClient(client)) {
    throw new Error(`${lastRelease} sqliteClient.js lost its start-up methods`);
  }
  client.connect(file);
  try {
    await client.initTables();
    await client.cleanupEmptySessions();
  } finally {
    client.close();
  }
};

const userVersion = (db: Database.Database) =>
  db.pragma("user_version", { simple: true });

const backups = () =>
  fs.readdirSync(dir).filter((name) => name.includes(".backup-v"));

describe("a new database", () => {
  test("has every table and declared index, at the latest version", () => {
    const db = open(":memory:");

    expect(userVersion(db)).toBe(LATEST_VERSION);
    expect(tables(db)).toEqual([
      "ai_messages",
      "ask_chat_messages",
      "ask_chat_search",
      "ask_chat_turns",
      "ask_chats",
      "preset_append_overrides",
      "session_insights",
      "sessions",
      "summaries",
      "transcripts",
    ]);
    expect(indexes(db)).toContain("idx_session_insights_session");
  });

  test("enforces foreign keys on the connection", () => {
    const db = open(":memory:");

    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  test("a fresh file gets no backup", () => {
    open(path.join(dir, "whisper.db"));

    expect(backups()).toEqual([]);
  });
});

describe.each(fixtures)("a database left by %s", (fixture) => {
  test("migrates without losing or changing a row of a kept table", () => {
    const file = restore(fixture);
    const kept = readOnly(file, keptContents);

    const db = open(file);

    expect(userVersion(db)).toBe(LATEST_VERSION);
    expect(contents(db, kept)).toEqual(kept);
    expect(db.pragma("integrity_check", { simple: true })).toBe("ok");
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });

  test("loses the tables and columns nothing reads", () => {
    const file = restore(fixture);
    expect(readOnly(file, tables)).toEqual(
      expect.arrayContaining(DROPPED_TABLES),
    );
    expect(readOnly(file, shape)).toContain("sessions.sync_state");

    const db = open(file);

    expect(
      tables(db).filter((table) => DROPPED_TABLES.includes(table)),
    ).toEqual([]);
    expect(
      shape(db).filter((column) =>
        DROPPED_COLUMNS.includes(column.split(".")[1] ?? ""),
      ),
    ).toEqual([]);
  });

  test(`still starts in ${lastRelease} after migrating, and a later start keeps every row`, async () => {
    const file = restore(fixture);
    open(file).close();
    const migrated = readOnly(file, contents);

    await startLastRelease(file);

    readOnly(file, (db) => {
      expect(userVersion(db)).toBe(LATEST_VERSION);
      expect(contents(db, migrated)).toEqual(migrated);
      for (const table of SETTINGS_TABLES) {
        expect(
          db.prepare(`SELECT COUNT(*) FROM "${table}"`).pluck().get(),
        ).toBe(0);
      }
    });
    const db = open(file);
    expect(contents(db, migrated)).toEqual(migrated);
    expect(db.pragma("integrity_check", { simple: true })).toBe("ok");
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });

  test("ends with every table, column and index a new database has", () => {
    const fresh = open(":memory:");
    const db = open(restore(fixture));

    expect(shape(db)).toEqual(expect.arrayContaining(shape(fresh)));
    expect(indexes(db)).toEqual(expect.arrayContaining(indexes(fresh)));
  });

  test("is copied, unmigrated, next to itself first", () => {
    const file = restore(fixture);
    const before = readOnly(file, contents);

    open(file).close();

    const backup = backupPath({ path: file, version: 0 });
    expect(backups()).toEqual([path.basename(backup)]);
    readOnly(backup, (db) => {
      expect(userVersion(db)).toBe(0);
      expect(contents(db)).toEqual(before);
    });
  });
});

describe("an existing database", () => {
  test("gets an index it was missing", () => {
    const file = restore("seeded-v1.7.0.sql");
    const db = new Database(file);
    db.exec("DROP INDEX idx_session_insights_session");
    db.close();

    expect(indexes(open(file))).toContain("idx_session_insights_session");
  });

  test("keeps only the newest backup", () => {
    const file = restore("seeded-v1.7.0.sql");
    fs.writeFileSync(`${file}.backup-v7`, "older");
    fs.writeFileSync(path.join(dir, "notes.txt"), "kept");

    open(file).close();

    expect(backups()).toEqual(["whisper.db.backup-v0"]);
    expect(fs.existsSync(path.join(dir, "notes.txt"))).toBe(true);
  });

  test("opening it again changes nothing and makes no new backup", () => {
    const file = restore("seeded-v1.7.0.sql");
    open(file).close();
    fs.rmSync(backupPath({ path: file, version: 0 }));
    const before = readOnly(file, (db) => ({
      shape: shape(db),
      contents: contents(db),
    }));

    const db = open(file);

    expect(userVersion(db)).toBe(LATEST_VERSION);
    expect({ shape: shape(db), contents: contents(db) }).toEqual(before);
    expect(backups()).toEqual([]);
  });
});

describe("a database whose users saved preset text", () => {
  test("keeps each user's text once the preset rows are dropped", () => {
    const db = open(restore("seeded-v1.7.0.sql"));
    const presets = createPresetRepository({ db });

    expect(
      presets
        .getPresets({ userId: "user-1" })
        .map(({ id, append_text }) => [id, append_text]),
    ).toEqual([
      ["customer-support", ""],
      ["meetings", ""],
      ["recruiting", ""],
      ["sales", "Mention the discount."],
      ["school", ""],
    ]);
    expect(
      db
        .prepare(
          "SELECT preset_id, uid FROM preset_append_overrides ORDER BY preset_id",
        )
        .raw()
        .all(),
    ).toEqual([
      ["meetings", "default_user"],
      ["sales", "user-1"],
    ]);
  });
});

describe("dropping the dead tables and columns", () => {
  test("changes nothing when run again on a migrated database", () => {
    const db = open(restore("seeded-v1.7.0.sql"));
    const before = { shape: shape(db), contents: contents(db) };

    dropDeadTablesAndColumns.up(db);

    expect({ shape: shape(db), contents: contents(db) }).toEqual(before);
  });
});

describe("a database an older build deleted conversations in", () => {
  const ORPHANS = `
    INSERT INTO transcripts (id, session_id, speaker, text) VALUES ('gone-line', 'deleted', 'Me', 'hello');
    INSERT INTO ai_messages (id, session_id, role, content) VALUES ('gone-turn', 'deleted', 'user', 'why');
    INSERT INTO summaries (session_id, text) VALUES ('deleted', 'what happened');
    INSERT INTO session_insights (id, session_id, analysis_round, payload_json, created_at)
      VALUES ('gone-insight', 'deleted', 1, '{"summary":["what was said"]}', 1);
  `;

  const addPresetOverride = (file: string) => {
    const db = new Database(file);
    db.exec(`
      INSERT INTO preset_append_overrides (preset_id, uid, append_text, updated_at)
        VALUES ('sales', 'ann', 'Ask about the budget.', 1);
    `);
    db.close();
  };

  const addOrphans = (file: string) => {
    const db = new Database(file);
    db.exec(ORPHANS);
    db.close();
  };

  test("loses the rows a deleted conversation left behind, and nothing else (B09)", () => {
    const file = restore("seeded-v1.7.0.sql");
    addPresetOverride(file);
    const kept = readOnly(file, keptContents);
    addOrphans(file);

    const db = open(file);

    expect(contents(db, kept)).toEqual(kept);
  });

  test("keeps every row when a session has no id, as no row can be proven orphaned", () => {
    const file = path.join(dir, "whisper.db");
    open(file, { migrations: migrations.slice(0, 2) }).close();
    addOrphans(file);
    const db = new Database(file);
    opened.push(db);
    db.exec(
      "INSERT INTO sessions (id, uid, title, session_type, started_at) VALUES (NULL, 'ann', 'No id', 'listen', 1)",
    );
    const before = contents(db);

    deleteOrphanedConversationRows.up(db);

    expect(contents(db)).toEqual(before);
  });
});

describe("a database a dev build left at version 1", () => {
  test("loses the tables nothing reads and keeps every other row", () => {
    const file = restore("seeded-v1.7.0.sql");
    const v1 = new Database(file);
    migrations[0]?.up(v1);
    v1.pragma("user_version = 1");
    v1.close();
    const kept = readOnly(file, keptContents);

    const db = open(file);

    expect(userVersion(db)).toBe(LATEST_VERSION);
    expect(
      tables(db).filter((table) => DROPPED_TABLES.includes(table)),
    ).toEqual([]);
    expect(contents(db, kept)).toEqual(kept);
    expect(backups()).toEqual(["whisper.db.backup-v1"]);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});

describe("the migration list", () => {
  test("has one file per step, numbered by its place in the list", () => {
    const files = fs
      .readdirSync(
        path.join(import.meta.dirname, "../../../src/main/db/migrations"),
      )
      .filter((file) => /^\d{3}-.+\.ts$/.test(file))
      .sort();

    expect(files).toEqual(
      migrations.map(
        ({ name }, index) => `${String(index + 1).padStart(3, "0")}-${name}.ts`,
      ),
    );
  });
});

describe("a database a newer build migrated", () => {
  const fromNewerBuild = (change: (db: Database.Database) => void) => {
    const file = path.join(dir, "whisper.db");
    open(file).close();
    const db = new Database(file);
    change(db);
    db.pragma(`user_version = ${LATEST_VERSION + 5}`);
    db.close();
    return file;
  };

  test("opens as is when every column this build reads is there", () => {
    const file = fromNewerBuild((db) =>
      db.exec("ALTER TABLE sessions ADD COLUMN pinned INTEGER"),
    );

    const db = open(file);

    expect(userVersion(db)).toBe(LATEST_VERSION + 5);
    expect(columns(db, "sessions")).toContain("pinned");
    expect(backups()).toEqual([]);
  });

  test("is refused, untouched, when a column this build reads is gone", () => {
    const file = fromNewerBuild((db) =>
      db.exec("ALTER TABLE sessions DROP COLUMN title"),
    );
    const before = readOnly(file, (db) => ({
      shape: shape(db),
      contents: contents(db),
    }));

    expect(() => open(file)).toThrow(NewerDatabaseError);
    expect(() => open(file)).toThrow(/sessions\.title/);

    readOnly(file, (db) => {
      expect(userVersion(db)).toBe(LATEST_VERSION + 5);
      expect({ shape: shape(db), contents: contents(db) }).toEqual(before);
    });
    expect(backups()).toEqual([]);
  });

  test("opens without writing a row, even the defaults", () => {
    const file = fromNewerBuild((db) =>
      db.exec(
        "INSERT INTO sessions (id, uid, session_type) VALUES ('s-empty', 'default_user', 'listen')",
      ),
    );
    const before = readOnly(file, (db) => contents(db));

    const db = open(file);

    expect(contents(db)).toEqual(before);
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  test("is refused, untouched, when a table gained a column this build cannot fill", () => {
    const file = fromNewerBuild((db) =>
      db.exec(`
        CREATE TABLE session_insights_next (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, analysis_round INTEGER NOT NULL, payload_json TEXT NOT NULL, created_at INTEGER NOT NULL, scope TEXT NOT NULL);
        DROP TABLE session_insights;
        ALTER TABLE session_insights_next RENAME TO session_insights;
      `),
    );
    const before = readOnly(file, (db) => ({
      shape: shape(db),
      contents: contents(db),
    }));

    expect(() => open(file)).toThrow(NewerDatabaseError);
    expect(() => open(file)).toThrow(/session_insights\.scope/);

    readOnly(file, (db) => {
      expect({ shape: shape(db), contents: contents(db) }).toEqual(before);
    });
  });
});

describe("a migration that fails", () => {
  const snapshot = (file: string) =>
    readOnly(file, (db) => ({
      version: userVersion(db),
      shape: shape(db),
      contents: contents(db),
    }));

  const expectUntouched = ({
    file,
    before,
  }: {
    file: string;
    before: ReturnType<typeof snapshot>;
  }) => {
    expect(snapshot(file)).toEqual(before);
    expect(before.version).toBe(0);
    expect(backups()).toEqual([
      path.basename(backupPath({ path: file, version: 0 })),
    ]);
    expect(userVersion(open(file))).toBe(LATEST_VERSION);
  };

  test("leaves the file at its old version when a later step throws", () => {
    const file = restore("seeded-dev-0.2.4.sql");
    const before = snapshot(file);

    expect(() =>
      open(file, {
        migrations: [
          ...migrations,
          {
            name: "adds-then-throws",
            up: (db) => {
              db.exec("ALTER TABLE sessions ADD COLUMN pinned INTEGER");
              throw new Error("step failed");
            },
          },
        ],
      }),
    ).toThrow("step failed");

    expectUntouched({ file, before });
  });

  test("is refused when it leaves a row pointing at nothing", () => {
    const file = restore("seeded-dev-0.2.4.sql");
    const before = snapshot(file);

    expect(() =>
      open(file, {
        migrations: [
          ...migrations,
          {
            name: "orphan-row",
            up: (db) =>
              db.exec(`
                CREATE TABLE notes (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions (id));
                INSERT INTO notes (id, session_id) VALUES ('n-1', 'no-such-session');
              `),
          },
        ],
      }),
    ).toThrow(/foreign key/);

    expectUntouched({ file, before });
  });

  test("does not start when the backup cannot be written", () => {
    const file = restore("seeded-v1.7.0.sql");
    const before = snapshot(file);
    const backup = backupPath({ path: file, version: 0 });
    fs.mkdirSync(backup);
    fs.writeFileSync(path.join(backup, "occupied"), "");

    expect(() => open(file)).toThrow(BackupError);

    expect(snapshot(file)).toEqual(before);
  });
});
