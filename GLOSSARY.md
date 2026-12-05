# WhisperV2

The Whisper desktop app and its local dashboard. These are the words the code, tests and docs use.

## Language

**Dashboard**:
The local web app (`whisper_web/`) that the desktop shows inside its header window and that the main process serves on a localhost port. It is not a deployed site.
_Avoid_: web app, frontend, website

**Audio stream**:
One of the two live audio feeds the desktop transcribes: the microphone (`me`) or the system audio (`them`). Not the LLM stream route.
_Avoid_: channel, track, source

**Lease**:
Permission to transcribe a set number of seconds on each audio stream, issued by WhisperAPP. Defined in `../WhisperAPP/GLOSSARY.md`.

**Migration**:
One numbered step that changes the desktop database's schema, in `src/main/db/migrations/`; the last one applied is the database's version (`PRAGMA user_version`). Not WhisperAPP's SQL migrations.
_Avoid_: schema sync, schema update
