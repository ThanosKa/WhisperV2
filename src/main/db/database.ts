import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { logger } from "@/main/logger/logger";
import { DEFAULT_USER_ID } from "./default-user";
import { migrations } from "./migrations/migrations";
import { nowSeconds } from "./now-seconds";

const log = logger.child({ module: "Database" });

export type OpenDatabase = {
  db: Database.Database;
  close: () => void;
};

export const LATEST_VERSION = migrations.length;

export class NewerDatabaseError extends Error {
  readonly version: number;
  readonly missing: readonly string[];

  constructor({
    version,
    missing,
  }: {
    version: number;
    missing: readonly string[];
  }) {
    super(
      `Database is at version ${version}, this build knows ${LATEST_VERSION}; missing ${missing.join(", ")}`,
    );
    this.name = "NewerDatabaseError";
    this.version = version;
    this.missing = missing;
  }
}

const VersionSchema = z.number().int().nonnegative();
const NameRowSchema = z.object({ name: z.string() }).loose();
const IdRowSchema = z.object({ id: z.string() });

export const backupPath = ({
  path: file,
  version,
}: {
  path: string;
  version: number;
}): string => `${file}.backup-v${version}`;

export function openDatabase({ path: file }: { path: string }): OpenDatabase {
  const inMemory = file === ":memory:";
  const existed = !inMemory && fs.existsSync(file);
  if (!inMemory) fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new Database(file);
  try {
    db.pragma("journal_mode = WAL");
    const version = userVersion(db);
    if (version > LATEST_VERSION) {
      requireKnownShape({ db, version });
    } else if (version < LATEST_VERSION) {
      if (existed) backUp({ db, file, version });
      migrate({ db, from: version });
    }
    db.pragma("foreign_keys = ON");
    insertDefaultRows(db);
    deleteEmptySessions(db);
  } catch (err) {
    db.close();
    throw err;
  }
  log.info({ dbPath: file, version: userVersion(db) }, "Database open");
  return { db, close: () => db.close() };
}

const userVersion = (db: Database.Database): number =>
  VersionSchema.parse(db.pragma("user_version", { simple: true }));

const migrate = ({ db, from }: { db: Database.Database; from: number }) => {
  db.pragma("foreign_keys = OFF");
  for (const [index, migration] of migrations.entries()) {
    const version = index + 1;
    if (version <= from) continue;
    db.transaction(() => {
      migration.up(db);
      const violations = z
        .array(z.unknown())
        .parse(db.pragma("foreign_key_check"));
      if (violations.length > 0) {
        throw new Error(
          `Migration ${version} (${migration.name}) broke ${violations.length} foreign key(s)`,
        );
      }
      db.pragma(`user_version = ${version}`);
    })();
    log.info({ version, name: migration.name }, "Migration applied");
  }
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
  const target = backupPath({ path: file, version });
  fs.rmSync(target, { force: true });
  db.prepare("VACUUM INTO ?").run(target);
  const dir = path.dirname(file);
  const prefix = `${path.basename(file)}.backup-v`;
  for (const name of fs.readdirSync(dir)) {
    const older = path.join(dir, name);
    if (name.startsWith(prefix) && older !== target) fs.rmSync(older);
  }
  log.info({ backup: target }, "Database backed up before migrating");
};

const columnsByTable = (db: Database.Database): string[] =>
  z
    .array(NameRowSchema)
    .parse(
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
        )
        .all(),
    )
    .flatMap(({ name: table }) =>
      z
        .array(NameRowSchema)
        .parse(db.prepare(`PRAGMA table_info("${table}")`).all())
        .map(({ name: column }) => `${table}.${column}`),
    );

const requireKnownShape = ({
  db,
  version,
}: {
  db: Database.Database;
  version: number;
}) => {
  const reference = new Database(":memory:");
  migrate({ db: reference, from: 0 });
  const expected = columnsByTable(reference);
  reference.close();
  const present = new Set(columnsByTable(db));
  const missing = expected.filter((column) => !present.has(column));
  if (missing.length > 0) throw new NewerDatabaseError({ version, missing });
  log.warn(
    { version, latestVersion: LATEST_VERSION },
    "Database is from a newer build; opening it without migrating",
  );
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
