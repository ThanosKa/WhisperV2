import { randomUUID } from 'crypto';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { SessionIdSchema, type SessionId } from '../../shared/sessionId';
import { logger } from '../logger/logger';
import { nowSeconds } from '../db/nowSeconds';

const log = logger.child({ module: 'AskRepository' });

// A row of `ai_messages` (db/schema.ts), as `SELECT *` reads it.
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

export type NewAiMessage = {
    sessionId: SessionId | null;
    role: string;
    content: string;
    model?: string | undefined;
};

export function createAskRepository({ db }: { db: Database.Database }) {
    function addAiMessage({ sessionId, role, content, model = 'unknown' }: NewAiMessage) {
            const messageId = randomUUID();
        const now = nowSeconds();
        const query = `INSERT INTO ai_messages (id, session_id, sent_at, role, content, model, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    
        try {
            db.prepare(query).run(messageId, sessionId, now, role, content, model, now);
            return { id: messageId };
        } catch (err) {
            log.error({ err, sessionId }, 'Failed to add AI message');
            throw err;
        }
    }

    function getAllAiMessagesBySessionId(sessionId: SessionId): AiMessageRow[] {
        const query = "SELECT * FROM ai_messages WHERE session_id = ? ORDER BY sent_at ASC";
        return z.array(AiMessageRowSchema).parse(db.prepare(query).all(sessionId));
    }

    return { addAiMessage, getAllAiMessagesBySessionId };
}
