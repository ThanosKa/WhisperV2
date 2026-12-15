import { randomUUID } from "crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import { logger } from "@/main/logger/logger";
import { nowSeconds } from "@/main/db/now-seconds";

const log = logger.child({ module: "SessionRepository" });

export const SessionRowSchema = z.object({
  id: SessionIdSchema,
  uid: z.string(),
  title: z.string().nullable(),
  session_type: z.string().nullable(),
  started_at: z.number().nullable(),
  ended_at: z.number().nullable(),
  updated_at: z.number().nullable(),
});

export type SessionRow = z.infer<typeof SessionRowSchema>;

export type SessionType = "ask" | "listen";

const LAST_WORDS_OR_START = `COALESCE(
  (SELECT MAX(t.start_at) FROM transcripts t WHERE t.session_id = sessions.id),
  started_at,
  @now
)`;

const parseOptionalRow = (row: unknown): SessionRow | undefined =>
  row === undefined ? undefined : SessionRowSchema.parse(row);

export function createSessionRepository({ db }: { db: Database.Database }) {
  function getById(id: string): SessionRow | undefined {
    return parseOptionalRow(
      db.prepare("SELECT * FROM sessions WHERE id = ?").get(id),
    );
  }

  function create({
    userId,
    type = "ask",
  }: {
    userId: string | null;
    type?: SessionType;
  }): SessionId | null {
    if (!userId) {
      log.warn("Cannot create session: user not authenticated");
      return null;
    }
    const uid = userId;
    const sessionId = SessionIdSchema.parse(randomUUID());
    const now = nowSeconds();
    const query = `INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`;

    try {
      db.prepare(query).run(
        sessionId,
        uid,
        `Session @ ${new Date().toLocaleTimeString("en-US")}`,
        type,
        now,
        now,
      );
      log.info({ sessionId, type }, "Created session");
      return sessionId;
    } catch (err) {
      log.error({ err, type }, "Failed to create session");
      throw err;
    }
  }

  function getAllByUserId({ userId }: { userId: string | null }): SessionRow[] {
    if (!userId) {
      log.warn("Cannot get sessions: user not authenticated");
      return [];
    }
    const uid = userId;
    const query =
      "SELECT id, uid, title, session_type, started_at, ended_at, updated_at FROM sessions WHERE uid = ? ORDER BY started_at DESC";
    return z.array(SessionRowSchema).parse(db.prepare(query).all(uid));
  }

  function updateTitle({ id, title }: { id: SessionId; title: string }): {
    changes: number;
  } {
    const result = db
      .prepare("UPDATE sessions SET title = ? WHERE id = ?")
      .run(title, id);
    return { changes: result.changes };
  }

  function end(id: SessionId): { changes: number } {
    const now = nowSeconds();
    const query = `UPDATE sessions SET ended_at = ?, updated_at = ? WHERE id = ?`;
    const result = db.prepare(query).run(now, now, id);
    return { changes: result.changes };
  }

  function endAtLastLine(id: SessionId): { changes: number } {
    const query = `UPDATE sessions SET ended_at = ${LAST_WORDS_OR_START}, updated_at = @now
      WHERE id = @id`;
    const result = db.prepare(query).run({ id, now: nowSeconds() });
    return { changes: result.changes };
  }

  function touch(id: SessionId): { changes: number } {
    const now = nowSeconds();
    const query = "UPDATE sessions SET updated_at = ? WHERE id = ?";
    const result = db.prepare(query).run(now, id);
    return { changes: result.changes };
  }

  function endAllActiveSessions({ userId }: { userId: string | null }): {
    changes: number;
  } {
    if (!userId) {
      log.info("Skipping endAllActiveSessions: user not authenticated");
      return { changes: 0 };
    }
    const query = `UPDATE sessions SET ended_at = ${LAST_WORDS_OR_START}, updated_at = @now
      WHERE ended_at IS NULL AND uid = @uid`;

    try {
      const result = db.prepare(query).run({ uid: userId, now: nowSeconds() });
      log.info({ ended: result.changes }, "Ended active sessions");
      return { changes: result.changes };
    } catch (err) {
      log.error({ err }, "Failed to end all active sessions");
      throw err;
    }
  }

  function endOtherListens({
    userId,
    keep,
  }: {
    userId: string | null;
    keep: SessionId | null;
  }): { changes: number } {
    if (!userId) return { changes: 0 };
    const query = `UPDATE sessions SET ended_at = ${LAST_WORDS_OR_START}, updated_at = @now
      WHERE uid = @uid AND session_type = 'listen' AND ended_at IS NULL AND id IS NOT @keep`;
    const result = db
      .prepare(query)
      .run({ uid: userId, keep, now: nowSeconds() });
    if (result.changes > 0)
      log.info({ ended: result.changes }, "Ended listen sessions left open");
    return { changes: result.changes };
  }

  function findLatestUnfinishedListen({
    userId,
  }: {
    userId: string | null;
  }): SessionRow | undefined {
    if (!userId) return undefined;
    const uid = userId;
    const query = `
            SELECT * FROM sessions
            WHERE uid = ?
              AND session_type = 'listen'
              AND ended_at IS NULL
            ORDER BY started_at DESC
            LIMIT 1
        `;
    return parseOptionalRow(db.prepare(query).get(uid));
  }

  return {
    getById,
    create,
    getAllByUserId,
    updateTitle,
    end,
    endAtLastLine,
    touch,
    endAllActiveSessions,
    endOtherListens,
    findLatestUnfinishedListen,
  };
}
