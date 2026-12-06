import { randomUUID } from "crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import { logger } from "@/main/logger/logger";
import { nowSeconds } from "@/main/db/now-seconds";
import type { AudioStream } from "./lease-client";

const log = logger.child({ module: "SttRepository" });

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

export type Speaker = "Me" | "Them";

export const speakerOf: Record<AudioStream, Speaker> = {
  me: "Me",
  them: "Them",
};

export type NewTranscript = {
  sessionId: SessionId;
  speaker: string;
  text: string;
};

export function createSttRepository({ db }: { db: Database.Database }) {
  function addTranscript({ sessionId, speaker, text }: NewTranscript): {
    id: string;
  } {
    const transcriptId = randomUUID();
    const now = nowSeconds();
    const query = `INSERT INTO transcripts (id, session_id, start_at, speaker, text, created_at) VALUES (?, ?, ?, ?, ?, ?)`;

    try {
      db.prepare(query).run(transcriptId, sessionId, now, speaker, text, now);
      return { id: transcriptId };
    } catch (err) {
      log.error({ err, sessionId }, "Failed to add transcript");
      throw err;
    }
  }

  function getAllTranscriptsBySessionId(sessionId: string): TranscriptRow[] {
    const query =
      "SELECT * FROM transcripts WHERE session_id = ? ORDER BY start_at ASC";
    return z.array(TranscriptRowSchema).parse(db.prepare(query).all(sessionId));
  }

  return { addTranscript, getAllTranscriptsBySessionId };
}
