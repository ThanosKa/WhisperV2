# 05: Dashboard activity and session pages

Status: done
Type: task
**Model:** Opus (the largest dashboard area: lists, details, transcript and loading states)
Blocked by: 03 (and `refactor/dashboard-small-modules` merged into `dev`)

## What to build

Follow the spec's "What becomes what" rows for `components/activity/` and `components/shared/`:

- Stats: `stat-card`. Session list: `card` rows with `badge`, `empty` and `skeleton`.
- Session page: `page-header`, then `panel` for the summary, transcript and questions. The transcript side panel is a `detail-drawer` or a `panel`, whichever keeps today's layout.
- `message-bubble.tsx` and `markdown.tsx` stay Whisper's. Their colors come from Kosmos tokens: your own lines `primary`, the other speaker `muted`.
- `copy-button.tsx` becomes a ghost icon `button` with a `tooltip`. `confirm-dialog.tsx` uses `dialog`. `loading-screen.tsx` and `try-again.tsx` use `skeleton` and the `error-page` block.

## Done when

- `pnpm check` passes.
- `run.sh --build` changes only the activity and details screens (15 of 36). The owner approves before `run.sh update`.

## Comments
