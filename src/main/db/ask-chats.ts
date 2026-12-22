import { randomUUID } from "crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import { EFFORTS, type Effort } from "@/shared/agent-contract";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import { nowSeconds } from "@/main/db/now-seconds";

export const AskChatIdSchema = z.string().brand<"AskChatId">();

export type AskChatId = z.infer<typeof AskChatIdSchema>;

export type AskContentBlock = { type: string; [key: string]: unknown };

export type AskChatMessage =
  | { role: "user"; content: string | AskContentBlock[]; effort?: Effort }
  | { role: "assistant"; content: string | AskContentBlock[] };

export type AskChat = {
  id: AskChatId;
  sessionId: SessionId;
  model: string;
  effort: string;
  promptVersion: string;
  createdAt: number;
};

const BlockShapeSchema = z.object({ type: z.string() }).loose();

const BlockKeptAsStoredSchema = z.custom<AskContentBlock>(
  (value) => BlockShapeSchema.safeParse(value).success,
);

const ContentSchema = z.union([z.string(), z.array(BlockKeptAsStoredSchema)]);

const ChatRowSchema = z.object({
  id: AskChatIdSchema,
  session_id: SessionIdSchema,
  model: z.string(),
  effort: z.string(),
  prompt_version: z.string(),
  created_at: z.number(),
});

const MessageRowSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content_json: z.string(),
  effort: z.enum(EFFORTS).nullable().catch(null),
});

const isCompaction = (message: AskChatMessage): boolean =>
  typeof message.content !== "string" &&
  message.content.some((block) => block.type === "compaction");

export function createAskChats({
  db,
  now = nowSeconds,
}: {
  db: Database.Database;
  now?: () => number;
}) {
  const get = (chatId: AskChatId): AskChat | null => {
    const row: unknown = db
      .prepare("SELECT * FROM ask_chats WHERE id = ?")
      .get(chatId);
    if (row === undefined) return null;
    const chat = ChatRowSchema.parse(row);
    return {
      id: chat.id,
      sessionId: chat.session_id,
      model: chat.model,
      effort: chat.effort,
      promptVersion: chat.prompt_version,
      createdAt: chat.created_at,
    };
  };

  const messages = (chatId: AskChatId): AskChatMessage[] =>
    z
      .array(MessageRowSchema)
      .parse(
        db
          .prepare(
            "SELECT role, content_json, effort FROM ask_chat_messages WHERE chat_id = ? ORDER BY seq ASC",
          )
          .all(chatId),
      )
      .map(({ role, content_json, effort }) => {
        const content = ContentSchema.parse(JSON.parse(content_json));
        return role === "user" && effort !== null
          ? { role, content, effort }
          : { role, content };
      });

  return {
    start: ({
      sessionId,
      model,
      effort,
      promptVersion,
    }: {
      sessionId: SessionId;
      model: string;
      effort: string;
      promptVersion: string;
    }): AskChat => {
      const chat: AskChat = {
        id: AskChatIdSchema.parse(randomUUID()),
        sessionId,
        model,
        effort,
        promptVersion,
        createdAt: now(),
      };
      db.prepare(
        "INSERT INTO ask_chats (id, session_id, model, effort, prompt_version, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      ).run(chat.id, sessionId, model, effort, promptVersion, chat.createdAt);
      return chat;
    },
    get,
    append: ({
      chatId,
      message,
    }: {
      chatId: AskChatId;
      message: AskChatMessage;
    }): void => {
      const { changes } = db
        .prepare(
          `INSERT INTO ask_chat_messages (chat_id, seq, role, content_json, effort, created_at)
           SELECT c.id, COALESCE((SELECT MAX(seq) FROM ask_chat_messages WHERE chat_id = c.id), 0) + 1, ?, ?, ?, ?
           FROM ask_chats c WHERE c.id = ?`,
        )
        .run(
          message.role,
          JSON.stringify(message.content),
          message.role === "user" ? (message.effort ?? null) : null,
          now(),
          chatId,
        );
      if (changes === 0) throw new Error("Ask chat not found");
    },
    messages,
    toSend: (chatId: AskChatId): AskChatMessage[] => {
      const all = messages(chatId);
      const latest = all.findLastIndex(isCompaction);
      return latest === -1 ? all : all.slice(latest);
    },
  };
}

export type AskChats = ReturnType<typeof createAskChats>;
