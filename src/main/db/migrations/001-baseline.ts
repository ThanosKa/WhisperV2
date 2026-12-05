import type Database from "better-sqlite3";
import { z } from "zod";
import type { Migration } from "./migrations";

const TABLES: Record<
  string,
  {
    columns: readonly (readonly [name: string, type: string])[];
    constraints?: readonly string[];
  }
> = {
  users: {
    columns: [
      ["uid", "TEXT PRIMARY KEY"],
      ["display_name", "TEXT NOT NULL"],
      ["email", "TEXT NOT NULL"],
      ["created_at", "INTEGER"],
      ["auto_update_enabled", "INTEGER DEFAULT 1"],
    ],
  },
  sessions: {
    columns: [
      ["id", "TEXT PRIMARY KEY"],
      ["uid", "TEXT NOT NULL"],
      ["title", "TEXT"],
      ["session_type", "TEXT DEFAULT 'ask'"],
      ["started_at", "INTEGER"],
      ["ended_at", "INTEGER"],
      ["sync_state", "TEXT DEFAULT 'clean'"],
      ["updated_at", "INTEGER"],
    ],
  },
  transcripts: {
    columns: [
      ["id", "TEXT PRIMARY KEY"],
      ["session_id", "TEXT NOT NULL"],
      ["start_at", "INTEGER"],
      ["end_at", "INTEGER"],
      ["speaker", "TEXT"],
      ["text", "TEXT"],
      ["lang", "TEXT"],
      ["created_at", "INTEGER"],
      ["sync_state", "TEXT DEFAULT 'clean'"],
    ],
  },
  ai_messages: {
    columns: [
      ["id", "TEXT PRIMARY KEY"],
      ["session_id", "TEXT NOT NULL"],
      ["sent_at", "INTEGER"],
      ["role", "TEXT"],
      ["content", "TEXT"],
      ["tokens", "INTEGER"],
      ["model", "TEXT"],
      ["created_at", "INTEGER"],
      ["sync_state", "TEXT DEFAULT 'clean'"],
    ],
  },
  summaries: {
    columns: [
      ["session_id", "TEXT PRIMARY KEY"],
      ["generated_at", "INTEGER"],
      ["model", "TEXT"],
      ["text", "TEXT"],
      ["tldr", "TEXT"],
      ["bullet_json", "TEXT"],
      ["action_json", "TEXT"],
      ["tokens_used", "INTEGER"],
      ["updated_at", "INTEGER"],
      ["sync_state", "TEXT DEFAULT 'clean'"],
    ],
  },
  prompt_presets: {
    columns: [
      ["id", "TEXT PRIMARY KEY"],
      ["uid", "TEXT NOT NULL"],
      ["title", "TEXT NOT NULL"],
      ["prompt", "TEXT NOT NULL"],
      ["is_default", "INTEGER NOT NULL"],
      ["created_at", "INTEGER"],
      ["sync_state", "TEXT DEFAULT 'clean'"],
      ["append_text", "TEXT"],
    ],
  },
  preset_append_overrides: {
    columns: [
      ["preset_id", "TEXT NOT NULL"],
      ["uid", "TEXT NOT NULL"],
      ["append_text", "TEXT"],
      ["updated_at", "INTEGER"],
    ],
    constraints: ["PRIMARY KEY (preset_id, uid)"],
  },
  provider_settings: {
    columns: [
      ["provider", "TEXT NOT NULL"],
      ["selected_llm_model", "TEXT"],
      ["selected_stt_model", "TEXT"],
      ["is_active_llm", "INTEGER DEFAULT 0"],
      ["is_active_stt", "INTEGER DEFAULT 0"],
      ["created_at", "INTEGER"],
      ["updated_at", "INTEGER"],
    ],
    constraints: ["PRIMARY KEY (provider)"],
  },
  shortcuts: {
    columns: [
      ["action", "TEXT PRIMARY KEY"],
      ["accelerator", "TEXT NOT NULL"],
      ["created_at", "INTEGER"],
    ],
  },
  permissions: {
    columns: [["uid", "TEXT PRIMARY KEY"]],
  },
  session_insights: {
    columns: [
      ["id", "TEXT PRIMARY KEY"],
      ["session_id", "TEXT NOT NULL"],
      ["analysis_round", "INTEGER NOT NULL"],
      ["payload_json", "TEXT NOT NULL"],
      ["created_at", "INTEGER NOT NULL"],
    ],
  },
};

const INDEXES = [
  "CREATE INDEX IF NOT EXISTS idx_session_insights_session ON session_insights (session_id, analysis_round)",
];

const ColumnNamesSchema = z.array(z.object({ name: z.string() }).loose());

export const baseline: Migration = {
  name: "baseline",
  up: (db: Database.Database) => {
    for (const [table, { columns, constraints = [] }] of Object.entries(
      TABLES,
    )) {
      const existing = ColumnNamesSchema.parse(
        db.prepare(`PRAGMA table_info("${table}")`).all(),
      ).map((column) => column.name);
      if (existing.length === 0) {
        db.exec(
          `CREATE TABLE "${table}" (${[
            ...columns.map(([name, type]) => `"${name}" ${type}`),
            ...constraints,
          ].join(", ")})`,
        );
        continue;
      }
      for (const [name, type] of columns) {
        if (existing.includes(name)) continue;
        db.exec(`ALTER TABLE "${table}" ADD COLUMN "${name}" ${type}`);
      }
    }
    for (const index of INDEXES) db.exec(index);
  },
};
