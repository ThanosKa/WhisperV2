import type Database from 'better-sqlite3';
import { z } from 'zod';
import { logger } from '../../logger/logger';
import { errorMessage } from '../../logger/errors';
import { SessionIdSchema } from '../../../shared/sessionId';
import { nowSeconds } from '../nowSeconds';

const log = logger.child({ module: 'UserRepository' });

// A row of `users` (db/schema.ts).
export const UserRowSchema = z.object({
    uid: z.string(),
    display_name: z.string(),
    email: z.string(),
    created_at: z.number().nullable(),
    auto_update_enabled: z.number().nullable(),
});

export type UserRow = z.infer<typeof UserRowSchema>;

// What `findOrCreate` needs from a signed-in user; a WhisperAPP profile has these fields.
export type NewUser = { uid: string; displayName?: string | null | undefined; email?: string | null | undefined };

// The plan and quota live in WhisperAPP, not in SQLite. The caller reads them from the signed-in profile.
export type CloudPlan = {
    uid: string;
    displayName?: string | null | undefined;
    email?: string | null | undefined;
    plan?: string | null | undefined;
    apiQuota?: unknown;
};

// Adds the cloud plan and quota to the local row. With no local row yet, builds one from the cloud profile.
export function mergeCloudPlan<Row extends UserRow>({ row, cloud }: { row: Row | null | undefined; cloud: CloudPlan | null | undefined }) {
    if (!cloud || !cloud.plan) return row;
    if (row) return { ...row, plan: cloud.plan, apiQuota: cloud.apiQuota || null };
    return {
        uid: cloud.uid,
        display_name: cloud.displayName || '',
        email: cloud.email || '',
        plan: cloud.plan,
        apiQuota: cloud.apiQuota || null,
    };
}

const SessionIdRowSchema = z.object({ id: SessionIdSchema });

export function createUserRepository({ db }: { db: Database.Database }) {
    function findOrCreate(user: NewUser | null | undefined): UserRow | null | undefined {
        if (!user || !user.uid) {
            throw new Error('User object and uid are required');
        }

        const { uid, displayName, email } = user;
        const now = nowSeconds();

        // Validate inputs
        const safeDisplayName = displayName || 'User';
        const safeEmail = email || 'no-email@example.com';

        const query = `
            INSERT INTO users (uid, display_name, email, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
                display_name=excluded.display_name,
                email=excluded.email
        `;

        try {
            log.info({ uid, displayName: safeDisplayName, email: safeEmail }, 'Creating or updating user');
            db.prepare(query).run(uid, safeDisplayName, safeEmail, now);
            const result = getById({ userId: uid });
            log.info({ uid, user: result }, 'User operation successful');
            return result;
        } catch (err) {
            log.error({ err, uid, displayName: safeDisplayName, email: safeEmail }, 'Failed to find or create user');
            throw new Error(`Failed to create user in database: ${errorMessage(err)}`);
        }
    }

    function getById({ userId: uid }: { userId: string | null | undefined }): UserRow | null | undefined {
        log.info({ uid }, 'getById called');

        if (!uid) {
            log.info({ uid }, 'Invalid uid provided, returning null');
            return null;
        }

        const row = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid);
        const result = row === undefined ? undefined : UserRowSchema.parse(row);
        log.info({ uid, user: result }, 'getById result');

        if (!result) {
            log.info({ uid }, 'No user found in the local database yet');
        }

        return result;
    }

    function update({ userId, displayName }: { userId: string | null; displayName: string }): { changes: number } | null {
        if (!userId) {
            log.warn('Cannot update user: not authenticated');
            return null;
        }
        const uid = userId;
        const result = db.prepare('UPDATE users SET display_name = ? WHERE uid = ?').run(displayName, uid);
        return { changes: result.changes };
    }

    function deleteById({ userId: uid }: { userId: string | null }): { success: true } {
        const userSessions = z.array(SessionIdRowSchema).parse(db.prepare('SELECT id FROM sessions WHERE uid = ?').all(uid));
        const sessionIds = userSessions.map(s => s.id);

        const transaction = db.transaction(() => {
            if (sessionIds.length > 0) {
                const placeholders = sessionIds.map(() => '?').join(',');
                db.prepare(`DELETE FROM transcripts WHERE session_id IN (${placeholders})`).run(...sessionIds);
                db.prepare(`DELETE FROM ai_messages WHERE session_id IN (${placeholders})`).run(...sessionIds);
                db.prepare(`DELETE FROM summaries WHERE session_id IN (${placeholders})`).run(...sessionIds);
                db.prepare(`DELETE FROM sessions WHERE uid = ?`).run(uid);
            }
            db.prepare('DELETE FROM prompt_presets WHERE uid = ? AND is_default = 0').run(uid);
            db.prepare('DELETE FROM users WHERE uid = ?').run(uid);
        });

        transaction();
        return { success: true };
    }

    return { findOrCreate, getById, update, deleteById };
}
