import type Database from 'better-sqlite3';
import sqliteClient from '../../../src/main/db/sqliteClient';
import { createSessionRepository } from '../../../src/main/db/repositories/session';
import { createUserRepository, type CloudPlan } from '../../../src/main/db/repositories/user';
import { createPresetRepository } from '../../../src/main/db/repositories/preset';
import { createAskRepository } from '../../../src/main/ask/askRepository';
import { createSttRepository } from '../../../src/main/listen/stt/sttRepository';
import { createSummaryRepository } from '../../../src/main/listen/summary/summaryRepository';
import { createInsightsRepository } from '../../../src/main/listen/summary/insightsRepository';

// The desktop app's side of the dashboard API in a test: the real schema on SQLite `:memory:`, the
// real repositories over it, who is signed in, and the preset notices sent to the windows.

/** What a route test sends its requests to. */
export type Target = {
    request: (path: string, init?: RequestInit) => Promise<Response>;
    close: () => Promise<void>;
};

export type PresetNotice = { action: string; presetId: string; title?: string | null };

export function createDesktop() {
    sqliteClient.connect(':memory:');
    sqliteClient.initTables();
    const db: Database.Database = sqliteClient.getDb();
    const repositories = {
        session: createSessionRepository({ db }),
        user: createUserRepository({ db }),
        preset: createPresetRepository({ db }),
        ask: createAskRepository({ db }),
        stt: createSttRepository({ db }),
        summary: { ...createSummaryRepository({ db }), ...createInsightsRepository({ db }) },
    };
    const signedIn: { id: string | null; cloud: CloudPlan | null } = { id: null, cloud: null };
    const presetNotices: PresetNotice[] = [];

    /** A session with fixed times, in seconds. */
    const seedSession = ({
        id,
        uid,
        type,
        title,
        startedAt,
        endedAt = null,
    }: {
        id: string;
        uid: string;
        type: 'ask' | 'listen';
        title: string;
        startedAt: number;
        endedAt?: number | null;
    }) => {
        db.prepare('INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
            id,
            uid,
            title,
            type,
            startedAt,
            endedAt,
            startedAt
        );
    };

    const signIn = ({ uid, name }: { uid: string; name: string }) => {
        repositories.user.findOrCreate({ uid, displayName: name, email: `${uid}@example.com` });
        signedIn.id = uid;
    };

    return { db, repositories, signedIn, presetNotices, seedSession, signIn, close: () => sqliteClient.close() };
}

export type Desktop = ReturnType<typeof createDesktop>;
