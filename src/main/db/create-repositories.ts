import type Database from "better-sqlite3";
import type { SessionId } from "@/shared/session-id";
import { createAskChats } from "./ask-chats";
import { createConversations, deleteConversations } from "./conversations";
import { createPresetRepository } from "./repositories/preset";
import { createSessionRepository } from "./repositories/session";
import { createUserRepository } from "./repositories/user";

export function createRepositories({ db }: { db: Database.Database }) {
  const conversations = createConversations({ db });
  return {
    session: {
      ...createSessionRepository({ db }),
      deleteWithRelatedData: (id: SessionId): { success: true } => {
        deleteConversations({ db, ids: [id] });
        return { success: true };
      },
    },
    user: createUserRepository({ db }),
    preset: createPresetRepository({ db }),
    conversations,
    askChats: createAskChats({ db }),
    ask: {
      getAllAiMessagesBySessionId: (id: SessionId) =>
        conversations.of(id).askTurns(),
    },
    stt: {
      getAllTranscriptsBySessionId: (id: SessionId) =>
        conversations.of(id).transcripts(),
    },
    summary: {
      getSummaryBySessionId: (id: SessionId) => conversations.of(id).summary(),
      getAllInsightsBySessionId: (id: SessionId) =>
        conversations.of(id).insights(),
    },
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
