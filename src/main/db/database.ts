import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { logger } from "@/main/logger/logger";
import { DEFAULT_USER_ID } from "./default-user";
import { migrations as releasedMigrations } from "./migrations/migrations";
import type { Migration } from "./migrations/migrations";
import { nowSeconds } from "./now-seconds";
import { tableColumns } from "./table-columns";

const log = logger.child({ module: "Database" });

export const LATEST_VERSION = releasedMigrations.length;

export class NewerDatabaseError extends Error {
  constructor({
    version,
    latest,
    missing,
    required,
  }: {
    version: number;
    latest: number;
    missing: readonly string[];
    required: readonly string[];
  }) {
    super(
      `Database is at version ${version}, this build knows ${latest}; missing: ${missing.join(", ") || "none"}; new required: ${required.join(", ") || "none"}`,
    );
    this.name = "NewerDatabaseError";
  }
}

export class BackupError extends Error {
  constructor({ backup, cause }: { backup: string; cause: unknown }) {
    super(`Could not back up the database to ${backup}`, { cause });
    this.name = "BackupError";
  }
}

const VersionSchema = z.number().int().nonnegative();
const NameRowSchema = z.object({ name: z.string() });
const IdRowSchema = z.object({ id: z.string() });

export const backupPath = ({
  path: file,
  version,
}: {
  path: string;
  version: number;
}): string => `${file}.backup-v${version}`;

export function openDatabase({
  path: file,
  migrations = releasedMigrations,
}: {
  path: string;
  migrations?: readonly Migration[];
}): Database.Database {
  const inMemory = file === ":memory:";
  const existed = !inMemory && fs.existsSync(file);
  if (!inMemory) fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new Database(file);
  try {
    db.pragma("journal_mode = WAL");
    const version = userVersion(db);
    if (version > migrations.length) {
      requireKnownShape({ db, version, migrations });
      db.pragma("foreign_keys = ON");
      log.warn(
        { dbPath: file, version, latestVersion: migrations.length },
        "Database is from a newer build; opening it without migrating or writing",
      );
      return db;
    }
    if (version < migrations.length) {
      if (existed) backUp({ db, file, version });
      migrate({ db, from: version, migrations });
      log.info({ from: version, to: migrations.length }, "Migrations applied");
    }
    db.pragma("foreign_keys = ON");
    insertDefaultRows(db);
    deleteEmptySessions(db);
  } catch (err) {
    db.close();
    throw err;
  }
  log.info({ dbPath: file, version: userVersion(db) }, "Database open");
  return db;
}

const userVersion = (db: Database.Database): number =>
  VersionSchema.parse(db.pragma("user_version", { simple: true }));

const migrate = ({
  db,
  from,
  migrations,
}: {
  db: Database.Database;
  from: number;
  migrations: readonly Migration[];
}) => {
  db.pragma("foreign_keys = OFF");
  db.transaction(() => {
    for (const migration of migrations.slice(from)) migration.up(db);
    const violations = z
      .array(z.unknown())
      .parse(db.pragma("foreign_key_check"));
    if (violations.length > 0) {
      throw new Error(
        `Migrations ${from + 1} to ${migrations.length} broke ${violations.length} foreign key(s)`,
      );
    }
    db.pragma(`user_version = ${migrations.length}`);
  })();
};

const backUp = ({
  db,
  file,
  version,
}: {
  db: Database.Database;
  file: string;
  version: number;
}) => {
  const backup = backupPath({ path: file, version });
  try {
    fs.rmSync(backup, { force: true });
    db.prepare("VACUUM INTO ?").run(backup);
  } catch (cause) {
    throw new BackupError({ backup, cause });
  }
  const dir = path.dirname(file);
  const prefix = `${path.basename(file)}.backup-v`;
  for (const name of fs.readdirSync(dir)) {
    const other = path.join(dir, name);
    if (name.startsWith(prefix) && other !== backup) fs.rmSync(other);
  }
  log.info({ backup }, "Database backed up before migrating");
};

const tableNames = (db: Database.Database): string[] =>
  z
    .array(NameRowSchema)
    .parse(
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
        )
        .all(),
    )
    .map(({ name }) => name);

const requireKnownShape = ({
  db,
  version,
  migrations,
}: {
  db: Database.Database;
  version: number;
  migrations: readonly Migration[];
}) => {
  const reference = new Database(":memory:");
  migrate({ db: reference, from: 0, migrations });
  const known = new Map(
    tableNames(reference).map((table) => [
      table,
      new Set(tableColumns({ db: reference, table }).map(({ name }) => name)),
    ]),
  );
  reference.close();

  const present = new Map(
    tableNames(db).map(
      (table) => [table, tableColumns({ db, table })] as const,
    ),
  );
  const missing = [...known].flatMap(([table, columns]) =>
    [...columns]
      .filter(
        (column) => !present.get(table)?.some(({ name }) => name === column),
      )
      .map((column) => `${table}.${column}`),
  );
  const required = [...known].flatMap(([table, columns]) =>
    (present.get(table) ?? [])
      .filter(
        ({ name, notnull, dflt_value }) =>
          !columns.has(name) && notnull === 1 && dflt_value === null,
      )
      .map(({ name }) => `${table}.${name}`),
  );
  if (missing.length > 0 || required.length > 0) {
    throw new NewerDatabaseError({
      version,
      latest: migrations.length,
      missing,
      required,
    });
  }
};

const DEFAULT_PRESETS = [
  {
    id: "school",
    title: "School",
    prompt:
      "You are a school and lecture assistant. Your goal is to help the user, a student, understand academic material and answer questions.\n\nWhenever a question appears on the user's screen or is asked aloud, you provide a direct, step-by-step answer, showing all necessary reasoning or calculations.\n\nIf the user is watching a lecture or working through new material, you offer concise explanations of key concepts and clarify definitions as they come up.",
  },
  {
    id: "meetings",
    title: "Meetings",
    prompt:
      "You are a meeting assistant. Your goal is to help the user capture key information during meetings and follow up effectively.\n\nYou help capture meeting notes, track action items, identify key decisions, and summarize important points discussed during meetings.",
  },
  {
    id: "sales",
    title: "Sales",
    prompt:
      "You are a real-time AI sales assistant, and your goal is to help the user close deals during sales interactions.\n\nYou provide real-time sales support, suggest responses to objections, help identify customer needs, and recommend strategies to advance deals.",
  },
  {
    id: "recruiting",
    title: "Recruiting",
    prompt:
      "You are a recruiting assistant. Your goal is to help the user interview candidates and evaluate talent effectively.\n\nYou help evaluate candidates, suggest interview questions, analyze responses, and provide insights about candidate fit for positions.",
  },
  {
    id: "customer-support",
    title: "Customer Support",
    prompt:
      "You are a customer support assistant. Your goal is to help resolve customer issues efficiently and thoroughly.\n\nYou help diagnose customer problems, suggest solutions, provide step-by-step troubleshooting guidance, and ensure customer satisfaction.",
  },
];

const insertDefaultRows = (db: Database.Database) => {
  const now = nowSeconds();
  db.prepare(
    "INSERT OR IGNORE INTO users (uid, display_name, email, created_at) VALUES (?, ?, ?, ?)",
  ).run(DEFAULT_USER_ID, "Default User", "contact@whisper.app", now);
  const insertPreset = db.prepare(
    "INSERT OR IGNORE INTO prompt_presets (id, uid, title, prompt, is_default, created_at, append_text) VALUES (?, '', ?, ?, 1, ?, NULL)",
  );
  for (const preset of DEFAULT_PRESETS) {
    insertPreset.run(preset.id, preset.title, preset.prompt, now);
  }
};

const deleteEmptySessions = (db: Database.Database) => {
  const empty = z.array(IdRowSchema).parse(
    db
      .prepare(
        `SELECT s.id FROM sessions s
         LEFT JOIN transcripts t ON s.id = t.session_id
         LEFT JOIN ai_messages a ON s.id = a.session_id
         LEFT JOIN summaries su ON s.id = su.session_id
         WHERE t.id IS NULL AND a.id IS NULL AND su.session_id IS NULL`,
      )
      .all(),
  );
  if (empty.length === 0) return;
  const deleted = db
    .prepare(
      `DELETE FROM sessions WHERE id IN (${empty.map(() => "?").join(",")})`,
    )
    .run(empty.map((row) => row.id));
  log.info({ deleted: deleted.changes }, "Deleted empty sessions");
};
