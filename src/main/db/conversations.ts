import { randomUUID } from "crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import { logger } from "@/main/logger/logger";
import { nowSeconds } from "@/main/db/now-seconds";
import {
  SessionRowSchema,
  type SessionRow,
  type SessionType,
} from "@/main/db/repositories/session";

const log = logger.child({ module: "Conversations" });

export const TranscriptRowSchema = z.object({
  id: z.string(),
  session_id: SessionIdSchema,
  start_at: z.number().nullable(),
  end_at: z.number().nullable(),
  speaker: z.string().nullable(),
  text: z.string().nullable(),
  lang: z.string().nullable(),
  created_at: z.number().nullable(),
  sync_state: z.string().nullable(),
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
  sync_state: z.string().nullable(),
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
  sync_state: z.string().nullable(),
});

export type SummaryRow = z.infer<typeof SummaryRowSchema>;

export const InsightPayloadSchema = z.object({
  summary: z.array(z.string()),
  actions: z.array(z.string()),
  followUps: z.array(z.string()),
  sections: z.array(z.unknown()),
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

export type Speaker = z.infer<typeof SpeakerSchema>;

export const AskRoleSchema = z.enum(["user", "assistant"]);

export type AskRole = z.infer<typeof AskRoleSchema>;

export type SearchScope = "title" | "all";

export type Page<T> = { items: T[]; nextOffset: number | null; total: number };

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
    for (const table of OWNED_TABLES) {
      db.prepare(`DELETE FROM ${table} WHERE session_id IN (${marks})`).run(
        ids,
      );
    }
    db.prepare(`DELETE FROM sessions WHERE id IN (${marks})`).run(ids);
  })();
}

export function deleteOrphanedRows(db: Database.Database): number {
  return db.transaction(() =>
    OWNED_TABLES.reduce(
      (deleted, table) =>
        deleted +
        db
          .prepare(
            `DELETE FROM ${table} WHERE session_id NOT IN (SELECT id FROM sessions)`,
          )
          .run().changes,
      0,
    ),
  )();
}

const pageOf = <T>({
  items,
  limit,
  offset,
}: {
  items: T[];
  limit: number;
  offset: number;
}): Page<T> => {
  const page = items.slice(offset, offset + limit);
  return {
    items: page,
    nextOffset:
      offset + page.length < items.length ? offset + page.length : null,
    total: items.length,
  };
};

const SearchRowSchema = SessionRowSchema.extend({
  summary_tldr: z.string().nullable(),
  summary_text: z.string().nullable(),
});

type SearchRow = z.infer<typeof SearchRowSchema>;

const StatsSchema = z.object({
  totalMeetingSeconds: z.number(),
  totalQuestions: z.number(),
});

const includesText = ({
  text,
  needle,
}: {
  text: string | null;
  needle: string;
}) => (text || "").toLowerCase().includes(needle);

export function createConversations({
  db,
  now = nowSeconds,
}: {
  db: Database.Database;
  now?: () => number;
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
      speaker,
      text,
    }: {
      sessionId: SessionId;
      speaker: Speaker;
      text: string;
    }): { id: string } => {
      const id = randomUUID();
      const at = now();
      db.prepare(
        "INSERT INTO transcripts (id, session_id, start_at, speaker, text, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      ).run(id, sessionId, at, speaker, text, at);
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
        log.warn({ sessionId, action }, "Conversation of another user blocked");
        return null;
      }
      return session;
    };

    const list = ({ type }: { type?: SessionType } = {}): SessionRow[] =>
      z
        .array(SessionRowSchema)
        .parse(
          db
            .prepare(
              "SELECT * FROM sessions WHERE uid = ? AND (? IS NULL OR session_type = ?) ORDER BY started_at DESC",
            )
            .all(uid, type ?? null, type ?? null),
        );

    const search = ({
      q,
      scope,
      limit,
      offset,
    }: {
      q: string;
      scope: SearchScope;
      limit: number;
      offset: number;
    }): Page<SessionRow> => {
      const needle = q.trim().toLowerCase();
      const matches: Record<SearchScope, (row: SearchRow) => boolean> = {
        title: (row) =>
          needle !== "" && includesText({ text: row.title, needle }),
        all: (row) =>
          needle === "" ||
          includesText({ text: row.title, needle }) ||
          includesText({ text: row.summary_tldr, needle }) ||
          includesText({ text: row.summary_text, needle }),
      };
      const rows = z.array(SearchRowSchema).parse(
        db
          .prepare(
            `SELECT s.*, su.tldr AS summary_tldr, su.text AS summary_text
               FROM sessions s
               LEFT JOIN summaries su ON su.session_id = s.id AND s.session_type = 'listen'
               WHERE s.uid = ?
               ORDER BY s.started_at DESC`,
          )
          .all(uid),
      );
      return pageOf({
        items: rows
          .filter(matches[scope])
          .map((row) => SessionRowSchema.parse(row)),
        limit,
        offset,
      });
    };

    const stats = (): z.infer<typeof StatsSchema> =>
      StatsSchema.parse(
        db
          .prepare(
            `SELECT
               COALESCE(SUM(CASE WHEN session_type = 'listen' AND started_at <> 0
                 THEN MAX(0, COALESCE(NULLIF(ended_at, 0), @now) - started_at) END), 0)
                 AS totalMeetingSeconds,
               (SELECT COUNT(*) FROM ai_messages a JOIN sessions q ON q.id = a.session_id
                 WHERE q.uid = @uid AND a.role = 'user') AS totalQuestions
             FROM sessions WHERE uid = @uid`,
          )
          .get({ uid, now: now() }),
      );

    return {
      list,
      page: ({
        type,
        limit,
        offset,
      }: {
        type: SessionType;
        limit: number;
        offset: number;
      }): Page<SessionRow> => pageOf({ items: list({ type }), limit, offset }),
      search,
      stats,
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
