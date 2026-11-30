# 14: Step-9 owner checklist

**What to build:** The owner has one list for step 9: the actions only they can take, in order, and the manual check. Follows [the spec](../spec.md), "Further Notes".

**Blocked by:** 02, 07

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). A list from the spec.

- [ ] The release order from the spec, with each owner action (apply the migration, Soniox temporary-key permission, raise the concurrent-stream limit from 10, set `SONIOX_API_KEY`)
- [ ] The manual check: a dev build listens against production for a minute, including one long call past a lease switch and one network drop
- [ ] Saved where the map points to for step 9, and linked from the map
- [ ] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
