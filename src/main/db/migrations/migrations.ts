import type Database from "better-sqlite3";
import { baseline } from "./001-baseline";
import { dropDeadTables } from "./002-drop-dead-tables";
import { deleteOrphanedConversationRows } from "./003-delete-orphaned-conversation-rows";
import { askChats } from "./004-ask-chats";

export type Migration = {
  name: string;
  up: (db: Database.Database) => void;
};

export const migrations: readonly Migration[] = [
  baseline,
  dropDeadTables,
  deleteOrphanedConversationRows,
  askChats,
];
