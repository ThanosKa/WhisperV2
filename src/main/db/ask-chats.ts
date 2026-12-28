import { randomUUID } from "crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import { EFFORTS, type Effort } from "@/shared/agent-contract";
import {
  AskChatIdSchema,
  FinishedAnswerSchema,
  type AskChatId,
  type AskChatSummary,
  type FinishedAnswer,
} from "@/shared/ask-thread";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import {
  deleteChatOnly,
  deleteConversations,
} from "@/main/db/delete-conversations";
import { foldCaseAndAccents } from "@/main/db/fold-text";
import { nowSeconds } from "@/main/db/now-seconds";
import { logger } from "@/main/logger/logger";

const log = logger.child({ module: "AskChats" });

export type AskContentBlock = { type: string; [key: string]: unknown };

export type AskChatMessage =
  | { role: "user"; content: string | AskContentBlock[]; effort?: Effort }
  | { role: "assistant"; content: string | AskContentBlock[] };

export type AskInstructions = { presetId: string; role: string | null };

export type HeardLines = { listenSessionId: SessionId | null; lines: number };

export type AskChat = {
  id: AskChatId;
  sessionId: SessionId;
  title: string;
  model: string;
  effort: string;
  promptVersion: string;
  intent: string | null;
  instructions: AskInstructions | null;
  containerId: string | null;
  heard: HeardLines;
  createdAt: number;
  lastActivityAt: number;
};

export type StoredTurn = {
  number: number;
  question: string;
  answer: FinishedAnswer;
  summarizedBefore: boolean;
  screenshot: string | null;
  askedAt: number;
};

const BlockShapeSchema = z.object({ type: z.string() }).loose();

const BlockKeptAsStoredSchema = z.custom<AskContentBlock>(
  (value) => BlockShapeSchema.safeParse(value).success,
);

const ContentSchema = z.union([z.string(), z.array(BlockKeptAsStoredSchema)]);

const ChatRowSchema = z.object({
  id: AskChatIdSchema,
  session_id: SessionIdSchema,
  title: z.string(),
  model: z.string(),
  effort: z.string(),
  prompt_version: z.string(),
  intent: z.string().nullable(),
  preset_id: z.string().nullable(),
  role: z.string().nullable(),
  container_id: z.string().nullable(),
  heard_session_id: SessionIdSchema.nullable(),
  heard_lines: z.number(),
  created_at: z.number(),
  last_activity_at: z.number(),
});

const SummaryRowSchema = ChatRowSchema.pick({
  id: true,
  title: true,
  last_activity_at: true,
});

const OwnerRowSchema = z.object({
  uid: z.string(),
  session_type: z.string().nullable(),
  session_id: SessionIdSchema,
});

const TurnRowSchema = z.object({
  number: z.number(),
  first_seq: z.number(),
  question: z.string(),
  answer_json: z.string(),
  summarized_before: z.number(),
  asked_at: z.number(),
});

const NumberRowSchema = z.object({ number: z.number() });

const SearchTextRowSchema = z.object({ text: z.string().nullable() });

const ImageBlockSchema = z.object({
  type: z.literal("image"),
  source: z.object({ type: z.literal("base64"), data: z.string() }),
});

const NOT_ANSWERED: FinishedAnswer = {
  kind: "interrupted",
  text: "",
  thinking: "",
  thinkingMs: null,
  citations: [],
  steps: [],
};

const MessageRowSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content_json: z.string(),
  effort: z.enum(EFFORTS).nullable().catch(null),
  seq: z.number(),
});

const isCompaction = (message: AskChatMessage): boolean =>
  typeof message.content !== "string" &&
  message.content.some((block) => block.type === "compaction");

const chatFrom = (row: z.infer<typeof ChatRowSchema>): AskChat => ({
  id: row.id,
  sessionId: row.session_id,
  title: row.title,
  model: row.model,
  effort: row.effort,
  promptVersion: row.prompt_version,
  intent: row.intent,
  instructions:
    row.preset_id === null ? null : { presetId: row.preset_id, role: row.role },
  containerId: row.container_id,
  heard: { listenSessionId: row.heard_session_id, lines: row.heard_lines },
  createdAt: row.created_at,
  lastActivityAt: row.last_activity_at,
});

const imageIn = (message: AskChatMessage): string | null => {
  if (typeof message.content === "string") return null;
  for (const block of message.content) {
    const image = ImageBlockSchema.safeParse(block);
    if (image.success) return image.data.source.data;
  }
  return null;
};

const matchOf = (query: string): string | null => {
  const words = foldCaseAndAccents(query).match(/[\p{L}\p{N}]+/gu);
  return words === null
    ? null
    : words.map((word) => `"${word}"*`).join(" AND ");
};

function indexForSearch({
  db,
  chatId,
}: {
  db: Database.Database;
  chatId: AskChatId;
}): void {
  const texts = z.array(SearchTextRowSchema).parse(
    db
      .prepare(
        `SELECT title AS text FROM ask_chats WHERE id = @chatId
         UNION ALL SELECT question FROM ask_chat_turns WHERE chat_id = @chatId
         UNION ALL SELECT json_extract(answer_json, '$.text') FROM ask_chat_turns WHERE chat_id = @chatId`,
      )
      .all({ chatId }),
  );
  db.prepare("DELETE FROM ask_chat_search WHERE chat_id = ?").run(chatId);
  db.prepare("INSERT INTO ask_chat_search (chat_id, text) VALUES (?, ?)").run(
    chatId,
    foldCaseAndAccents(texts.map(({ text }) => text ?? "").join("\n")),
  );
}

export function renameChatOf({
  db,
  sessionId,
  title,
}: {
  db: Database.Database;
  sessionId: SessionId;
  title: string;
}): void {
  const renamed = z
    .array(z.object({ id: AskChatIdSchema }))
    .parse(
      db
        .prepare(
          "UPDATE ask_chats SET title = ?, title_source = 'user' WHERE session_id = ? RETURNING id",
        )
        .all(title, sessionId),
    );
  for (const { id } of renamed) indexForSearch({ db, chatId: id });
}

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
    return row === undefined ? null : chatFrom(ChatRowSchema.parse(row));
  };

  const numbered = (
    chatId: AskChatId,
  ): { seq: number; message: AskChatMessage }[] =>
    z
      .array(MessageRowSchema)
      .parse(
        db
          .prepare(
            "SELECT seq, role, content_json, effort FROM ask_chat_messages WHERE chat_id = ? ORDER BY seq ASC",
          )
          .all(chatId),
      )
      .map(({ seq, role, content_json, effort }) => {
        const content = ContentSchema.parse(JSON.parse(content_json));
        return {
          seq,
          message:
            role === "user" && effort !== null
              ? { role, content, effort }
              : { role, content },
        };
      });

  const messages = (chatId: AskChatId): AskChatMessage[] =>
    numbered(chatId).map(({ message }) => message);

  const syncAskSessionTitle = (chatId: AskChatId): void => {
    db.prepare(
      `UPDATE sessions SET title = c.title FROM ask_chats c
       WHERE c.id = ? AND sessions.id = c.session_id AND sessions.session_type = 'ask'`,
    ).run(chatId);
  };

  const forUser = (uid: string) => {
    const owned = ({
      chatId,
      action,
    }: {
      chatId: AskChatId;
      action: "open" | "rename" | "remove";
    }): z.infer<typeof OwnerRowSchema> | null => {
      const row: unknown = db
        .prepare(
          `SELECT s.uid, s.session_type, c.session_id FROM ask_chats c
           JOIN sessions s ON s.id = c.session_id WHERE c.id = ?`,
        )
        .get(chatId);
      if (row === undefined) return null;
      const owner = OwnerRowSchema.parse(row);
      if (owner.uid !== uid) {
        log.warn({ chatId, action }, "Ask chat of another user blocked");
        return null;
      }
      return owner;
    };

    return {
      list: ({ query = "" }: { query?: string } = {}): AskChatSummary[] => {
        const match = matchOf(query);
        if (match === null && query.trim() !== "") return [];
        return z
          .array(SummaryRowSchema)
          .parse(
            db
              .prepare(
                `SELECT c.id, c.title, c.last_activity_at FROM ask_chats c
                 JOIN sessions s ON s.id = c.session_id
                 WHERE s.uid = @uid
                   AND EXISTS (SELECT 1 FROM ask_chat_turns t WHERE t.chat_id = c.id)
                   ${match === null ? "" : "AND c.id IN (SELECT chat_id FROM ask_chat_search WHERE ask_chat_search MATCH @match)"}
                 ORDER BY c.last_activity_at DESC, c.rowid DESC`,
              )
              .all(match === null ? { uid } : { uid, match }),
          )
          .map(({ id, title, last_activity_at }) => ({
            id,
            title,
            lastActivityAt: last_activity_at,
          }));
      },
      get: (chatId: AskChatId): AskChat | null =>
        owned({ chatId, action: "open" }) === null ? null : get(chatId),
      rename: ({
        chatId,
        title,
      }: {
        chatId: AskChatId;
        title: string;
      }): boolean => {
        if (owned({ chatId, action: "rename" }) === null) return false;
        db.transaction(() => {
          db.prepare(
            "UPDATE ask_chats SET title = ?, title_source = 'user' WHERE id = ?",
          ).run(title, chatId);
          syncAskSessionTitle(chatId);
          indexForSearch({ db, chatId });
        })();
        return true;
      },
      remove: (chatId: AskChatId): boolean => {
        const owner = owned({ chatId, action: "remove" });
        if (owner === null) return false;
        if (owner.session_type === "ask")
          deleteConversations({ db, ids: [owner.session_id] });
        else deleteChatOnly({ db, chatId });
        return true;
      },
    };
  };

  return {
    forUser,
    start: ({
      sessionId,
      title,
      model,
      effort,
      promptVersion,
      intent,
    }: Pick<
      AskChat,
      "sessionId" | "title" | "model" | "effort" | "promptVersion" | "intent"
    >): AskChat => {
      const id = AskChatIdSchema.parse(randomUUID());
      const at = now();
      const row: unknown = db
        .prepare(
          `INSERT INTO ask_chats (id, session_id, title, model, effort, prompt_version, intent, created_at, last_activity_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
        )
        .get(
          id,
          sessionId,
          title,
          model,
          effort,
          promptVersion,
          intent,
          at,
          at,
        );
      return chatFrom(ChatRowSchema.parse(row));
    },
    keepModel: ({
      chatId,
      model,
    }: {
      chatId: AskChatId;
      model: string;
    }): void => {
      db.prepare("UPDATE ask_chats SET model = ? WHERE id = ?").run(
        model,
        chatId,
      );
    },
    keepRequest: ({
      chatId,
      effort,
      instructions,
      containerId,
    }: {
      chatId: AskChatId;
      effort: Effort;
      instructions: AskInstructions;
      containerId: string | null;
    }): void => {
      db.prepare(
        "UPDATE ask_chats SET effort = ?, preset_id = ?, role = ?, container_id = ? WHERE id = ?",
      ).run(
        effort,
        instructions.presetId,
        instructions.role,
        containerId,
        chatId,
      );
    },
    keepHeard: ({
      chatId,
      heard,
    }: {
      chatId: AskChatId;
      heard: HeardLines;
    }): void => {
      db.prepare(
        "UPDATE ask_chats SET heard_session_id = ?, heard_lines = ? WHERE id = ?",
      ).run(heard.listenSessionId, heard.lines, chatId);
    },
    startTurn: ({
      chatId,
      question,
    }: {
      chatId: AskChatId;
      question: string;
    }): number =>
      db.transaction(() => {
        const row: unknown = db
          .prepare(
            `INSERT INTO ask_chat_turns (chat_id, number, first_seq, question, answer_json, summarized_before, asked_at)
             VALUES (
               @chatId,
               COALESCE((SELECT MAX(number) FROM ask_chat_turns WHERE chat_id = @chatId), 0) + 1,
               COALESCE((SELECT MAX(seq) FROM ask_chat_messages WHERE chat_id = @chatId), 0) + 1,
               @question, @answer, 0, @at
             ) RETURNING number`,
          )
          .get({
            chatId,
            question,
            answer: JSON.stringify(NOT_ANSWERED),
            at: now(),
          });
        db.prepare(
          "UPDATE ask_chats SET last_activity_at = ? WHERE id = ?",
        ).run(now(), chatId);
        indexForSearch({ db, chatId });
        return NumberRowSchema.parse(row).number;
      })(),
    rewind: ({
      chatId,
      number,
    }: {
      chatId: AskChatId;
      number: number;
    }): void => {
      db.transaction(() => {
        db.prepare(
          `DELETE FROM ask_chat_messages WHERE chat_id = @chatId AND seq >=
             (SELECT first_seq FROM ask_chat_turns WHERE chat_id = @chatId AND number = @number)`,
        ).run({ chatId, number });
        const { changes: dropped } = db
          .prepare(
            "DELETE FROM ask_chat_turns WHERE chat_id = ? AND number >= ?",
          )
          .run(chatId, number);
        if (dropped === 0) return;
        db.prepare(
          `DELETE FROM ai_messages WHERE chat_id = @chatId AND rowid >= COALESCE(
             (SELECT rowid FROM ai_messages WHERE chat_id = @chatId AND role = 'user'
              ORDER BY rowid DESC LIMIT 1 OFFSET @dropped - 1), 0)`,
        ).run({ chatId, dropped });
        indexForSearch({ db, chatId });
      })();
    },
    finishTurn: ({
      chatId,
      number,
      answer,
      summarizedBefore,
    }: Pick<StoredTurn, "number" | "answer" | "summarizedBefore"> & {
      chatId: AskChatId;
    }): void => {
      db.transaction(() => {
        const { changes } = db
          .prepare(
            "UPDATE ask_chat_turns SET answer_json = ?, summarized_before = ? WHERE chat_id = ? AND number = ?",
          )
          .run(
            JSON.stringify(answer),
            summarizedBefore ? 1 : 0,
            chatId,
            number,
          );
        if (changes === 0) return;
        db.prepare(
          "UPDATE ask_chats SET last_activity_at = ? WHERE id = ?",
        ).run(now(), chatId);
        indexForSearch({ db, chatId });
      })();
    },
    turns: (chatId: AskChatId): StoredTurn[] => {
      const rows = z
        .array(TurnRowSchema)
        .parse(
          db
            .prepare(
              "SELECT * FROM ask_chat_turns WHERE chat_id = ? ORDER BY number ASC",
            )
            .all(chatId),
        );
      const sent = numbered(chatId);
      return rows.map((row, index) => {
        const end = rows[index + 1]?.first_seq ?? Infinity;
        const asked = sent.filter(
          ({ seq, message }) =>
            message.role === "user" && seq >= row.first_seq && seq < end,
        );
        return {
          number: row.number,
          question: row.question,
          answer: FinishedAnswerSchema.parse(JSON.parse(row.answer_json)),
          summarizedBefore: row.summarized_before === 1,
          screenshot:
            asked
              .map(({ message }) => imageIn(message))
              .find((image) => image !== null) ?? null,
          askedAt: row.asked_at,
        };
      });
    },
    waitsForTitle: (chatId: AskChatId): boolean =>
      db
        .prepare(
          `SELECT 1 FROM ask_chats c
           WHERE c.id = ? AND c.title_source = 'question' AND 1 = (
             SELECT COUNT(*) FROM ask_chat_turns t
             WHERE t.chat_id = c.id AND json_extract(t.answer_json, '$.kind') = 'done'
           )`,
        )
        .get(chatId) !== undefined,
    nameByAi: ({
      chatId,
      title,
    }: {
      chatId: AskChatId;
      title: string;
    }): boolean =>
      db.transaction(() => {
        const { changes } = db
          .prepare(
            "UPDATE ask_chats SET title = ?, title_source = 'ai' WHERE id = ? AND title_source = 'question'",
          )
          .run(title, chatId);
        if (changes === 0) return false;
        syncAskSessionTitle(chatId);
        indexForSearch({ db, chatId });
        return true;
      })(),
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
