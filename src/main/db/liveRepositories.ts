import type Database from 'better-sqlite3';
import { createAskRepository } from '../ask/askRepository';
import { createInsightsRepository } from '../listen/summary/insightsRepository';
import { createSttRepository } from '../listen/stt/sttRepository';
import { createSummaryRepository } from '../listen/summary/summaryRepository';
import { createSettingsRepository } from '../settings/settingsRepository';
import { createPresetRepository } from './repositories/preset';
import { createSessionRepository } from './repositories/session';
import { createUserRepository } from './repositories/user';
import sqliteClient from './sqliteClient';

function buildRepositories({ db }: { db: Database.Database }) {
    return {
        session: createSessionRepository({ db }),
        user: createUserRepository({ db }),
        preset: createPresetRepository({ db }),
        ask: createAskRepository({ db }),
        stt: createSttRepository({ db }),
        summary: { ...createSummaryRepository({ db }), ...createInsightsRepository({ db }) },
        settings: createSettingsRepository({ db }),
    };
}

export type Repositories = ReturnType<typeof buildRepositories>;

let cached: { db: Database.Database; repositories: Repositories } | null = null;

// The repositories over the app's open database. A stop-gap until the factory tickets (05-08)
// pass `db` into each service from the composition root, and this file is deleted. It reads
// `sqliteClient` at call time, so it follows a database that is closed and opened again.
export function liveRepositories(): Repositories {
    const db = sqliteClient.getDb();
    if (cached?.db !== db) cached = { db, repositories: buildRepositories({ db }) };
    return cached.repositories;
}
