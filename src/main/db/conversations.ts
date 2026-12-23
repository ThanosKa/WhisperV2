import { randomUUID } from "crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import type { AudioStream } from "@/shared/audio-stream";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import { logger, type Logger } from "@/main/logger/logger";
import { shortId } from "@/main/logger/short-id";
import { nowSeconds } from "@/main/db/now-seconds";
import {
  SessionRowSchema,
  type SessionRow,
} from "@/main/db/repositories/session";

export const TranscriptRowSchema = z.object({
  id: z.string(),
  session_id: SessionIdSchema,
  start_at: z.number().nullable(),
  end_at: z.number().nullable(),
  speaker: z.string().nullable(),
  text: z.string().nullable(),
  lang: z.string().nullable(),
  created_at: z.number().nullable(),
});

export type TranscriptRow = z.infer<typeof TranscriptRowSchema>;

export const AiMessageRowSchema = z.object({
  id: z.string(),
  session_id: SessionIdSchema,
  sent_at: z.number().nullable(),
  role: z.string().nullable(),
  content: z.string().nullable(),
  tokens: z.number().nullable(),
  model: z.string().nullable(),
  created_at: z.number().nullable(),
});

export type AiMessageRow = z.infer<typeof AiMessageRowSchema>;

export const SummaryRowSchema = z.object({
  session_id: SessionIdSchema,
  generated_at: z.number().nullable(),
  model: z.string().nullable(),
  text: z.string().nullable(),
  tldr: z.string().nullable(),
  bullet_json: z.string().nullable(),
  action_json: z.string().nullable(),
  tokens_used: z.number().nullable(),
  updated_at: z.number().nullable(),
});

export type SummaryRow = z.infer<typeof SummaryRowSchema>;

export const InsightPayloadSchema = z.object({
  summary: z.array(z.string()),
  actions: z.array(z.string()),
  followUps: z.array(z.string()),
  sections: z.array(z.unknown()),
  reply: z.string().optional(),
});

export type InsightPayload = z.infer<typeof InsightPayloadSchema>;

const InsightRowSchema = z.object({
  id: z.string(),
  session_id: SessionIdSchema,
  analysis_round: z.number(),
  payload_json: z.string(),
  created_at: z.number(),
});

export type Insight = z.infer<typeof InsightRowSchema> & {
  payload: InsightPayload;
};

export const SpeakerSchema = z.enum(["Me", "Them"]);

export const speakerOf = { me: "Me", them: "Them" } as const satisfies Record<
  AudioStream,
  z.infer<typeof SpeakerSchema>
>;

export const AskRoleSchema = z.enum(["user", "assistant"]);

export type AskRole = z.infer<typeof AskRoleSchema>;

export type ConversationDetails = {
  session: SessionRow;
  transcripts: TranscriptRow[];
  ai_messages: AiMessageRow[];
  summary: SummaryRow | null;
  insights: Insight[] | null;
};

const OWNED_TABLES = [
  "transcripts",
  "ai_messages",
  "summaries",
  "session_insights",
  "ask_chats",
] as const;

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
    db.prepare(
      `DELETE FROM ask_chat_messages WHERE chat_id IN (SELECT id FROM ask_chats WHERE session_id IN (${marks}))`,
    ).run(ids);
    for (const table of OWNED_TABLES) {
      db.prepare(`DELETE FROM ${table} WHERE session_id IN (${marks})`).run(
        ids,
      );
    }
    db.prepare(`DELETE FROM sessions WHERE id IN (${marks})`).run(ids);
  })();
}

const TextUnitSchema = z.object({
  session_id: SessionIdSchema,
  text: z.string().nullable(),
});

export type TextUnit = z.infer<typeof TextUnitSchema>;

export function createConversations({
  db,
  now = nowSeconds,
  log = logger.child({ module: "Conversations" }),
}: {
  db: Database.Database;
  now?: () => number;
  log?: Pick<Logger, "warn">;
}) {
  const of = (sessionId: SessionId) => ({
    transcripts: (): TranscriptRow[] =>
      z
        .array(TranscriptRowSchema)
        .parse(
          db
            .prepare(
              "SELECT * FROM transcripts WHERE session_id = ? ORDER BY start_at ASC",
            )
            .all(sessionId),
        ),
    askTurns: (): AiMessageRow[] =>
      z
        .array(AiMessageRowSchema)
        .parse(
          db
            .prepare(
              "SELECT * FROM ai_messages WHERE session_id = ? ORDER BY sent_at ASC",
            )
            .all(sessionId),
        ),
    summary: (): SummaryRow | null => {
      const row: unknown = db
        .prepare("SELECT * FROM summaries WHERE session_id = ?")
        .get(sessionId);
      return row ? SummaryRowSchema.parse(row) : null;
    },
    insights: (): Insight[] =>
      z
        .array(InsightRowSchema)
        .parse(
          db
            .prepare(
              "SELECT * FROM session_insights WHERE session_id = ? ORDER BY analysis_round ASC",
            )
            .all(sessionId),
        )
        .map((row) => ({
          ...row,
          payload: InsightPayloadSchema.parse(JSON.parse(row.payload_json)),
        })),
  });

  const record = {
    transcript: ({
      sessionId,
      stream,
      text,
    }: {
      sessionId: SessionId;
      stream: AudioStream;
      text: string;
    }): { id: string } => {
      const id = randomUUID();
      const at = now();
      db.prepare(
        "INSERT INTO transcripts (id, session_id, start_at, speaker, text, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      ).run(id, sessionId, at, speakerOf[stream], text, at);
      return { id };
    },
    askTurn: ({
      sessionId,
      role,
      content,
      model = "unknown",
    }: {
      sessionId: SessionId;
      role: AskRole;
      content: string;
      model?: string;
    }): { id: string } => {
      const id = randomUUID();
      const at = now();
      db.prepare(
        "INSERT INTO ai_messages (id, session_id, sent_at, role, content, model, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).run(id, sessionId, at, role, content, model, at);
      return { id };
    },
    insights: ({
      sessionId,
      analysisRound,
      payload,
    }: {
      sessionId: SessionId;
      analysisRound: number;
      payload: InsightPayload;
    }): { id: string } => {
      const id = randomUUID();
      db.prepare(
        "INSERT INTO session_insights (id, session_id, analysis_round, payload_json, created_at) VALUES (?, ?, ?, ?, ?)",
      ).run(id, sessionId, analysisRound, JSON.stringify(payload), now());
      return { id };
    },
    summary: ({
      sessionId,
      tldr,
      text,
      bullet_json,
      action_json,
      model = "unknown",
    }: {
      sessionId: SessionId;
      tldr: string | null;
      text: string;
      bullet_json: string;
      action_json: string;
      model?: string;
    }): void => {
      const at = now();
      db.prepare(
        `INSERT INTO summaries (session_id, generated_at, model, text, tldr, bullet_json, action_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET
           generated_at = excluded.generated_at,
           model = excluded.model,
           text = excluded.text,
           tldr = excluded.tldr,
           bullet_json = excluded.bullet_json,
           action_json = excluded.action_json,
           updated_at = excluded.updated_at`,
      ).run(sessionId, at, model, text, tldr, bullet_json, action_json, at);
    },
  };

  const forUser = (uid: string) => {
    const owned = ({
      sessionId,
      action,
    }: {
      sessionId: SessionId;
      action: "details" | "rename" | "remove";
    }): SessionRow | null => {
      const row: unknown = db
        .prepare("SELECT * FROM sessions WHERE id = ?")
        .get(sessionId);
      if (row === undefined) return null;
      const session = SessionRowSchema.parse(row);
      if (session.uid !== uid) {
        log.warn(
          {
            sessionId,
            sessionOwner: shortId(session.uid),
            currentUid: shortId(uid),
            action,
          },
          "Conversation of another user blocked",
        );
        return null;
      }
      return session;
    };

    const list = (): SessionRow[] =>
      z
        .array(SessionRowSchema)
        .parse(
          db
            .prepare(
              "SELECT * FROM sessions WHERE uid = ? ORDER BY started_at DESC",
            )
            .all(uid),
        );

    const textUnits = function* ({
      excludeSessionId,
    }: {
      excludeSessionId: SessionId | null;
    }): Generator<TextUnit> {
      const rows = db
        .prepare(
          `WITH mine AS (SELECT id, title FROM sessions WHERE uid = @uid AND id IS NOT @exclude)
           SELECT id AS session_id, title AS text FROM mine
           UNION ALL SELECT su.session_id, su.tldr FROM summaries su JOIN mine ON mine.id = su.session_id
           UNION ALL SELECT su.session_id, su.text FROM summaries su JOIN mine ON mine.id = su.session_id
           UNION ALL SELECT t.session_id, t.text FROM transcripts t JOIN mine ON mine.id = t.session_id
           UNION ALL SELECT a.session_id, a.content FROM ai_messages a JOIN mine ON mine.id = a.session_id`,
        )
        .iterate({ uid, exclude: excludeSessionId });
      for (const row of rows) yield TextUnitSchema.parse(row);
    };

    return {
      list,
      textUnits,
      details: (sessionId: SessionId): ConversationDetails | null => {
        const session = owned({ sessionId, action: "details" });
        if (!session) return null;
        const rows = of(sessionId);
        return {
          session,
          transcripts: rows.transcripts(),
          ai_messages: rows.askTurns(),
          summary: rows.summary(),
          insights: session.ended_at ? null : rows.insights(),
        };
      },
      rename: ({
        sessionId,
        title,
      }: {
        sessionId: SessionId;
        title: string;
      }): { changes: number } | null => {
        if (!owned({ sessionId, action: "rename" })) return null;
        const { changes } = db
          .prepare("UPDATE sessions SET title = ? WHERE id = ?")
          .run(title, sessionId);
        return { changes };
      },
      remove: (sessionId: SessionId): { success: true } | null => {
        if (!owned({ sessionId, action: "remove" })) return null;
        deleteConversations({ db, ids: [sessionId] });
        return { success: true };
      },
    };
  };

  return { forUser, record, of };
}

export type Conversations = ReturnType<typeof createConversations>;
