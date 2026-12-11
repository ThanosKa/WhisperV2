# Decisions

Each file in this folder records one decision about the code: what was decided and why. The code says what the app does. An ADR (architecture decision record) says why it does it that way.

| ADR                                                              | Status   | Decision                                                                                                                     |
| ---------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [desktop-database-migrations.md](desktop-database-migrations.md) | proposed | Numbered migrations for `whisper.db`, a backup before each, and what an older build does with a newer file.                  |
| [dashboard-test-data-seam.md](dashboard-test-data-seam.md)       | proposed | `createDashboardApp` takes a `DashboardData`, and the dashboard's tests run the real app over an in-memory one.              |
| [desktop-generated-preload.md](desktop-generated-preload.md)     | proposed | `window.api` is generated from the channel list into a committed file, and the typecheck proves every channel has a handler. |

## Add an ADR

Write one only when all three are true:

1. It is hard to reverse: changing your mind later costs real work.
2. It surprises a reader who has only the code.
3. It came from a real trade-off: there were other options, and you picked one for a reason.

If one is missing, write no ADR. A term goes in `GLOSSARY.md`, and a rule for agents goes in the nearest `CLAUDE.md`.

1. Create `docs/adr/<area>-<slug>.md`, with `<area>` set to `desktop` or `dashboard`.
2. Write the title as the decision, then `Status: proposed`.
3. In a few sentences, give the context, the decision and why. Add `Considered options` or `Consequences` only when a reader needs them.
4. Add a row to the table above in the same PR.

When the code moves away from an ADR, write a new ADR for the new decision, list the old approach under its considered options, and delete the old file.
