import type Database from "better-sqlite3";
import type { Migration } from "./migrations";

export const deleteOrphanedConversationRows: Migration = {
  name: "delete-orphaned-conversation-rows",
  up: (db: Database.Database) => {
    db.exec(`
      DELETE FROM transcripts WHERE session_id NOT IN (SELECT id FROM sessions);
      DELETE FROM ai_messages WHERE session_id NOT IN (SELECT id FROM sessions);
      DELETE FROM summaries WHERE session_id NOT IN (SELECT id FROM sessions);
      DELETE FROM session_insights WHERE session_id NOT IN (SELECT id FROM sessions);
    `);
  },
};
