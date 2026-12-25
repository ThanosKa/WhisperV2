# Desktop database: numbered migrations, a backup before each, and opening a newer file

Status: proposed

## Context

Until now every start synced `whisper.db` to one schema object by adding missing tables and columns. Nothing recorded which schema a file had, a column could never be dropped or changed, and declared indexes were ignored. Releases v1.5.0 to v1.7.0 all share that code, so every installed database is at `PRAGMA user_version` 0 with today's tables, sometimes with extra columns from older dev builds.

Migrations are numbered steps in `src/main/db/migrations/`. The last one applied is stored in `user_version`. `001-baseline` is idempotent: it brings any released database, and an empty one, to today's schema.

Two questions had to be decided: how to protect user data while a migration runs, and what to do when a user goes back to an older build after a newer one has migrated the file.

## Decision

1. All pending migrations run in one transaction, with one `foreign_key_check` before the commit; any dangling foreign key rolls back the lot. `foreign_keys` is turned off outside that transaction, as SQLite's table-rebuild procedure requires. The file is therefore always at its old version or the new one, so a backup's name always matches a state the user ran.
2. Before the first pending migration on an existing file, `openDatabase` copies it with `VACUUM INTO` to `whisper.db.backup-v<old version>` and deletes any other copy. A new file and `:memory:` get no copy.
3. No migration without a backup. If the copy fails (most often a full disk), `openDatabase` throws `BackupError` before migrating, and `index.ts` asks the user to free disk space and quits.
4. Downgrade. If `user_version` is above what this build knows, it does not migrate, never lowers `user_version`, and writes nothing: no default rows, no empty-session cleanup. It compares the file with the tables and columns its own migrations create:
   - All present: it opens the file and logs a warning.
   - Any missing, or a known table has a new `NOT NULL` column with no default (this build's inserts could not fill it): it throws `NewerDatabaseError` before writing anything. `index.ts` then shows an "Update Whisper" dialog with a button that opens the download page, and quits.

## What the released build does

We ran v1.7.0's database start-up code on databases this branch leaves behind:

- Migrated to version 1: no error, schema and rows unchanged, `user_version` stays 1.
- A future migration that dropped a table or a nullable column: v1.7.0 creates them again, empty, and runs.
- A future migration that dropped a `NOT NULL` column: v1.7.0 fails with "Cannot add a NOT NULL column with default value NULL", shows its start-up error, and leaves the file as it was.
- A table rebuilt with a foreign key: no error.

Migration 2 drops `provider_settings`, `shortcuts` and `permissions`, which no release reads. Migration 3 deletes the transcript lines, ask turns, summaries and insights whose session is gone; no release shows them. `tests/unit/db/database.test.ts` starts the last release's own database code on every migrated fixture: it creates the three again, empty, and keeps every other row.

## Consequences

- No released build changes `user_version`. After a user goes back to an old release and then forward again, the newer build does not repeat its migrations. A table or column that a migration dropped may come back, empty. Migrations that drop things must tolerate this, and code must read named columns, never `SELECT *` by position.
- Dropping a `NOT NULL` column makes the released builds fail to start on that file. Make a column nullable in one release and drop it in a later one.
- Opening a newer file is safe only while each migration keeps the columns that older builds read and adds no `NOT NULL` column without a default to a table they write. A migration that does either will make the older build refuse the file, with a clear message instead of failing on a query.
- One backup costs as much disk space as the database itself. Only the newest copy is kept.

## Considered

- Always refuse a newer file. This is simplest, but it would block any downgrade even when only additive migrations were applied.
- Lower `user_version` to the build's own version. The newer build would then run its migrations again on data they already changed.
- Keep every backup. Disk use would grow with every release.
