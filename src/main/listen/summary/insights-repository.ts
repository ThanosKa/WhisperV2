import crypto from "crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import { logger } from "@/main/logger/logger";
import { nowSeconds } from "@/main/db/now-seconds";

const log = logger.child({ module: "InsightsRepository" });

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

export type InsightRow = z.infer<typeof InsightRowSchema>;

export type Insight = InsightRow & { payload: InsightPayload };

export function createInsightsRepository({ db }: { db: Database.Database }) {
  function saveInsight({
    sessionId,
    analysisRound,
    payload,
  }: {
    sessionId: SessionId;
    analysisRound: number;
    payload: InsightPayload;
  }): {
    id: string;
  } {
    const id = crypto.randomUUID();
    const now = nowSeconds();
    const payloadJson = JSON.stringify(payload);

    const query = `INSERT INTO session_insights (id, session_id, analysis_round, payload_json, created_at) VALUES (?, ?, ?, ?, ?)`;
    try {
      db.prepare(query).run(id, sessionId, analysisRound, payloadJson, now);
      return { id };
    } catch (err) {
      log.error({ err, sessionId, analysisRound }, "Failed to save insight");
      throw err;
    }
  }

  function getAllInsightsBySessionId(sessionId: string): Insight[] {
    const query = `SELECT * FROM session_insights WHERE session_id = ? ORDER BY analysis_round ASC`;
    const rows = z
      .array(InsightRowSchema)
      .parse(db.prepare(query).all(sessionId));
    return rows.map((row) => ({
      ...row,
      payload: InsightPayloadSchema.parse(JSON.parse(row.payload_json)),
    }));
  }

  return { saveInsight, getAllInsightsBySessionId };
}
