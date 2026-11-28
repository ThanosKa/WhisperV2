import type Database from 'better-sqlite3';
import { createRepositories, type Repositories } from './createRepositories';
import sqliteClient from './sqliteClient';

let cached: { db: Database.Database; repositories: Repositories } | null = null;

// The repositories over the app's open database, for the services not yet built by the composition
// root (ask, listen, summary) and liveAuth. A stop-gap until tickets 06-08 pass the repositories into
// each service from the composition root, and this file is deleted. It reads `sqliteClient` at call
// time, so it follows a database that is closed and opened again.
export function liveRepositories(): Repositories {
    const db = sqliteClient.getDb();
    if (cached?.db !== db) cached = { db, repositories: createRepositories({ db }) };
    return cached.repositories;
}
