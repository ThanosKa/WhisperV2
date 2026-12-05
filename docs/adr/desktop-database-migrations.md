# Desktop database: numbered migrations, a backup before each, and opening a newer file

Status: proposed

## Context

Until now every start synced `whisper.db` to one schema object by adding missing tables and columns. Nothing recorded which schema a file had, a column could never be dropped or changed, and declared indexes were ignored. Releases v1.5.0 to v1.7.0 all share that code, so every installed database is at `PRAGMA user_version` 0 with today's tables, sometimes with extra columns from older dev builds.

Migrations are numbered steps in `src/main/db/migrations/`. The last one applied is stored in `user_version`. `001-baseline` is idempotent: it brings any released database, and an empty one, to today's schema.

Two questions had to be decided: how to protect user data while a migration runs, and what to do when a user goes back to an older build after a newer one has migrated the file.

## Decision

1. Each pending migration runs in its own transaction and is refused if it leaves a dangling foreign key.
2. Before the first pending migration on an existing file, `openDatabase` copies it with `VACUUM INTO` to `whisper.db.backup-v<old version>` and deletes any older copy. A new file and `:memory:` get no copy.
3. Downgrade. If `user_version` is above what this build knows, it does not migrate and never lowers `user_version`. It compares the file with the tables and columns its own migrations create:
   - All present: it opens the file and logs a warning.
   - Any missing: it throws `NewerDatabaseError` before writing anything. `index.ts` then asks the user to install the latest version and quits.

## What the released build does

We ran v1.7.0's database start-up code on databases this branch leaves behind:

- Migrated to version 1: no error, schema and rows unchanged, `user_version` stays 1.
- A future migration that dropped a table or a nullable column: v1.7.0 creates them again, empty, and runs.
- A future migration that dropped a `NOT NULL` column: v1.7.0 fails with "Cannot add a NOT NULL column with default value NULL", shows its start-up error, and leaves the file as it was.
- A table rebuilt with a foreign key: no error.

## Consequences

- No released build changes `user_version`. After a user goes back to an old release and then forward again, the newer build does not repeat its migrations. A table or column that a migration dropped may come back, empty. Migrations that drop things must tolerate this, and code must read named columns, never `SELECT *` by position.
- Dropping a `NOT NULL` column makes the released builds fail to start on that file. Make a column nullable in one release and drop it in a later one.
- Opening a newer file is safe only while each migration keeps the columns that older builds read. A migration that removes one of them will make the older build refuse the file, with a clear message instead of failing on a query.
- One backup costs as much disk space as the database itself. Only the newest copy is kept.

## Considered

- Always refuse a newer file. This is simplest, but it would block any downgrade even when only additive migrations were applied.
- Lower `user_version` to the build's own version. The newer build would then run its migrations again on data they already changed.
- Keep every backup. Disk use would grow with every release.
