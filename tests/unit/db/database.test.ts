import crypto from "node:crypto";
import fs from "node:fs";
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
import { tableColumns } from "@/main/db/table-columns";

const FIXTURES = path.join(import.meta.dirname, "../../fixtures/db");
const releases = z
  .record(z.string(), z.string())
  .parse(
    JSON.parse(fs.readFileSync(path.join(FIXTURES, "releases.json"), "utf8")),
  );
const fixtures = [
  ...Array.from(new Set(Object.values(releases)), (file) => `releases/${file}`),
  "seeded-v1.7.0.sql",
  "seeded-dev-0.2.4.sql",
];

const NameSchema = z.array(z.object({ name: z.string() }).loose());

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
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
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

const contents = (db: Database.Database, like?: Contents): Contents => {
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
      "permissions",
      "preset_append_overrides",
      "prompt_presets",
      "provider_settings",
      "session_insights",
      "sessions",
      "shortcuts",
      "summaries",
      "transcripts",
      "users",
    ]);
    expect(indexes(db)).toContain("idx_session_insights_session");
  });

  test("enforces foreign keys on the connection", () => {
    const db = open(":memory:");

    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  test("has the default user and the five default presets", () => {
    const db = open(":memory:");

    expect(db.prepare("SELECT uid FROM users").pluck().all()).toEqual([
      "default_user",
    ]);
    expect(
      db
        .prepare("SELECT id FROM prompt_presets WHERE is_default = 1")
        .pluck()
        .all(),
    ).toHaveLength(5);
  });

  test("a fresh file gets no backup", () => {
    open(path.join(dir, "whisper.db"));

    expect(backups()).toEqual([]);
  });
});

describe.each(fixtures)("a database left by %s", (fixture) => {
  test("migrates without losing or changing a row", () => {
    const file = restore(fixture);
    const before = readOnly(file, contents);

    const db = open(file);

    expect(userVersion(db)).toBe(LATEST_VERSION);
    expect(contents(db, before)).toEqual(before);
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
      db.exec("ALTER TABLE sessions DROP COLUMN sync_state"),
    );
    const before = readOnly(file, (db) => ({
      shape: shape(db),
      contents: contents(db),
    }));

    expect(() => open(file)).toThrow(NewerDatabaseError);
    expect(() => open(file)).toThrow(/sessions\.sync_state/);

    readOnly(file, (db) => {
      expect(userVersion(db)).toBe(LATEST_VERSION + 5);
      expect({ shape: shape(db), contents: contents(db) }).toEqual(before);
    });
    expect(backups()).toEqual([]);
  });

  test("opens without writing a row, even the defaults", () => {
    const file = fromNewerBuild((db) =>
      db.exec(`
        DELETE FROM prompt_presets WHERE id = 'school';
        INSERT INTO sessions (id, uid, session_type) VALUES ('s-empty', 'default_user', 'listen');
      `),
    );
    const before = readOnly(file, (db) => contents(db));

    const db = open(file);

    expect(contents(db)).toEqual(before);
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  test("is refused, untouched, when a table gained a column this build cannot fill", () => {
    const file = fromNewerBuild((db) =>
      db.exec(`
        CREATE TABLE shortcuts_next (action TEXT PRIMARY KEY, accelerator TEXT NOT NULL, created_at INTEGER, scope TEXT NOT NULL);
        DROP TABLE shortcuts;
        ALTER TABLE shortcuts_next RENAME TO shortcuts;
      `),
    );
    const before = readOnly(file, (db) => ({
      shape: shape(db),
      contents: contents(db),
    }));

    expect(() => open(file)).toThrow(NewerDatabaseError);
    expect(() => open(file)).toThrow(/shortcuts\.scope/);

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
