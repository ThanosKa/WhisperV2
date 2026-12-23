import type Database from "better-sqlite3";
import { createAskChats } from "./ask-chats";
import { createConversations } from "./conversations";
import { createPresetRepository } from "./repositories/preset";
import { createSessionRepository } from "./repositories/session";

export function createRepositories({ db }: { db: Database.Database }) {
  return {
    session: createSessionRepository({ db }),
    preset: createPresetRepository({ db }),
    conversations: createConversations({ db }),
    askChats: createAskChats({ db }),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
