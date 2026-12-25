import type Database from "better-sqlite3";
import type { Migration } from "./migrations";

export const askChatResume: Migration = {
  name: "ask-chat-resume",
  up: (db: Database.Database) => {
    db.exec(`
      ALTER TABLE ask_chats ADD COLUMN title TEXT NOT NULL DEFAULT '';
      ALTER TABLE ask_chats ADD COLUMN title_source TEXT NOT NULL DEFAULT 'question';
      ALTER TABLE ask_chats ADD COLUMN last_activity_at INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE ask_chats ADD COLUMN intent TEXT;
      ALTER TABLE ask_chats ADD COLUMN preset_id TEXT;
      ALTER TABLE ask_chats ADD COLUMN role TEXT;
      ALTER TABLE ask_chats ADD COLUMN container_id TEXT;
      ALTER TABLE ask_chats ADD COLUMN heard_session_id TEXT;
      ALTER TABLE ask_chats ADD COLUMN heard_lines INTEGER NOT NULL DEFAULT 0;
      UPDATE ask_chats SET last_activity_at = COALESCE(
        (SELECT MAX(m.created_at) FROM ask_chat_messages m WHERE m.chat_id = ask_chats.id),
        created_at
      );
      ALTER TABLE ai_messages ADD COLUMN chat_id TEXT;
      CREATE INDEX idx_ai_messages_chat ON ai_messages (chat_id);
      CREATE TABLE ask_chat_turns (
        chat_id TEXT NOT NULL,
        number INTEGER NOT NULL,
        first_seq INTEGER NOT NULL,
        question TEXT NOT NULL,
        answer_json TEXT NOT NULL,
        summarized_before INTEGER NOT NULL,
        asked_at INTEGER NOT NULL,
        PRIMARY KEY (chat_id, number)
      );
      CREATE VIRTUAL TABLE ask_chat_search USING fts5(
        chat_id UNINDEXED,
        text,
        content='',
        contentless_delete=1,
        contentless_unindexed=1,
        detail=none,
        tokenize="unicode61 categories 'L* N* Co Mc'"
      );
    `);
  },
};
