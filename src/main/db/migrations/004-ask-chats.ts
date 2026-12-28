import type Database from "better-sqlite3";
import type { Migration } from "./migrations";

export const askChats: Migration = {
  name: "ask-chats",
  up: (db: Database.Database) => {
    db.exec(`
      CREATE TABLE ask_chats (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        model TEXT NOT NULL,
        effort TEXT NOT NULL,
        prompt_version TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_ask_chats_session ON ask_chats (session_id);
      CREATE TABLE ask_chat_messages (
        chat_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        role TEXT NOT NULL,
        content_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (chat_id, seq)
      );
      CREATE TRIGGER ask_chat_messages_append_only
        BEFORE UPDATE ON ask_chat_messages
        BEGIN SELECT RAISE(ABORT, 'ask_chat_messages is append-only'); END;
    `);
  },
};
