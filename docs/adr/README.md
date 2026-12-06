# Decisions

- [desktop-database-migrations.md](desktop-database-migrations.md): numbered migrations for `whisper.db`, a backup before each, and what an older build does with a newer file.
- [dashboard-test-data-seam.md](dashboard-test-data-seam.md): `createWebApp` takes a `DashboardData`, and the dashboard's tests run the real app over an in-memory one.
- [desktop-generated-preload.md](desktop-generated-preload.md): `window.api` is generated from the channel list into a committed file, and the typecheck proves every channel has a handler.
