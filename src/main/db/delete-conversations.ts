import type Database from "better-sqlite3";
import type { SessionId } from "@/shared/session-id";

const CHAT_TABLES = [
  "ask_chat_messages",
  "ask_chat_turns",
  "ask_chat_search",
] as const;

const SESSION_TABLES = [
  "transcripts",
  "ai_messages",
  "summaries",
  "session_insights",
  "ask_chats",
] as const;

function wipeDeletedText({ db }: { db: Database.Database }): void {
  db.exec("INSERT INTO ask_chat_search (ask_chat_search) VALUES ('optimize')");
  db.pragma("wal_checkpoint(TRUNCATE)");
}

export function deleteConversations({
  db,
  ids,
}: {
  db: Database.Database;
  ids: readonly SessionId[];
}): void {
  if (ids.length === 0) return;
  const marks = ids.map(() => "?").join(",");
  db.transaction(() => {
    for (const table of CHAT_TABLES) {
      db.prepare(
        `DELETE FROM ${table} WHERE chat_id IN (SELECT id FROM ask_chats WHERE session_id IN (${marks}))`,
      ).run(ids);
    }
    for (const table of SESSION_TABLES) {
      db.prepare(`DELETE FROM ${table} WHERE session_id IN (${marks})`).run(
        ids,
      );
    }
    db.prepare(`DELETE FROM sessions WHERE id IN (${marks})`).run(ids);
  })();
  wipeDeletedText({ db });
}

export function deleteChatOnly({
  db,
  chatId,
}: {
  db: Database.Database;
  chatId: string;
}): void {
  db.transaction(() => {
    for (const table of [...CHAT_TABLES, "ai_messages"] as const) {
      db.prepare(`DELETE FROM ${table} WHERE chat_id = ?`).run(chatId);
    }
    db.prepare("DELETE FROM ask_chats WHERE id = ?").run(chatId);
  })();
  wipeDeletedText({ db });
}
