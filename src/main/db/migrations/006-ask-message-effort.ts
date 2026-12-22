import type Database from "better-sqlite3";
import type { Migration } from "./migrations";

export const askMessageEffort: Migration = {
  name: "ask-message-effort",
  up: (db: Database.Database) => {
    db.exec("ALTER TABLE ask_chat_messages ADD COLUMN effort TEXT");
  },
};
