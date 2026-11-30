# 14: Step-9 owner checklist

**What to build:** The owner has one list for step 9: the actions only they can take, in order, and the manual check. Follows [the spec](../spec.md), "Further Notes".

**Blocked by:** 02, 07

**Status:** done

**Model:** Sonnet (run `/model sonnet` before `/implement`). A list from the spec.

- [x] The release order from the spec, with each owner action (apply the migration, Soniox temporary-key permission, raise the concurrent-stream limit from 10, set `SONIOX_API_KEY`)
- [x] The manual check: a dev build listens against production for a minute, including one long call past a lease switch and one network drop
- [x] Saved where the map points to for step 9, and linked from the map
- [x] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite

**Done** in `.scratch/whisper-cleanup/step-9-checklist.md`, linked from the map. It also lists the facts from tickets 01-03 and the release doc: the required `SONIOX_API_KEY` secret, the unapplied migration, the draft release, silent notarization skips and the never-run `fake-server.spec.ts`.
