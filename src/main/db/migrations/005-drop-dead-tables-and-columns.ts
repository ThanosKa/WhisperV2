import type Database from "better-sqlite3";
import { tableColumns } from "@/main/db/table-columns";
import type { Migration } from "./migrations";

const SYNCED_TABLES = ["sessions", "transcripts", "ai_messages", "summaries"];

export const dropDeadTablesAndColumns: Migration = {
  name: "drop-dead-tables-and-columns",
  up: (db: Database.Database) => {
    db.exec(`
      DROP TABLE IF EXISTS users;
      DROP TABLE IF EXISTS prompt_presets;
    `);
    for (const table of SYNCED_TABLES) {
      const hasSyncState = tableColumns({ db, table }).some(
        ({ name }) => name === "sync_state",
      );
      if (hasSyncState) {
        db.exec(`ALTER TABLE "${table}" DROP COLUMN sync_state`);
      }
    }
  },
};
