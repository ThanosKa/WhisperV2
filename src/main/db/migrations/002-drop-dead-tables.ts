import type Database from "better-sqlite3";
import type { Migration } from "./migrations";

export const dropDeadTables: Migration = {
  name: "drop-dead-tables",
  up: (db: Database.Database) => {
    db.exec(`
      DROP TABLE IF EXISTS provider_settings;
      DROP TABLE IF EXISTS shortcuts;
      DROP TABLE IF EXISTS permissions;
    `);
  },
};
