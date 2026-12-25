# Error reporting from the desktop app

Status: resolved
Type: grilling
Blocked by: 15

## Question

The desktop app runs on each user's Mac and reports nothing back: errors go to `console.log` and are lost there. When something breaks for a user, the owner does not find out. The pino logger planned in [TypeScript migration approach](04-typescript-approach.md) stays local to the Mac. Step 2's suite already found one such error in normal use (`Object has been destroyed` in `windowManager.js` when the app quits during a window fade-out).

Industry practice for desktop apps is to send uncaught errors and native crashes to an error-tracking service. Decide:

- **Which service.** `@sentry/electron` is the common SDK for Electron: it catches errors in main and in the windows, plus native crashes, and maps them to source lines through source maps. It can send to Sentry, or to Better Stack's error tracking, which the owner already uses and which accepts Sentry SDKs.
- **What leaves the Mac.** Errors, stack traces, the app version, the OS version and an anonymous install id. Never transcripts, audio, screenshots, prompts or LLM answers. Decide whether the user id is attached, and how the privacy policy says it.
- **Opt-out.** Whether users can turn it off, and where.
- **When.** After step 4a-1 (main and preload in TypeScript), so stack traces point at the new code through source maps. The order is recorded in [Order of the work](07-work-order.md) once this ticket is resolved.
- **Logs.** Whether pino's error-level logs go to the same service as breadcrumbs (the steps that led to an error), or stay local.

## Answer

Resolved 2026-12-08 with the owner.

1. **Service:** Better Stack error tracking, the personal team, through `@sentry/electron` pointed at a new Errors app "Whisper Desktop" (the agent creates it through the `betterstack` connector). Its alerts go to `#all-personal` with the other personal projects. `pino` stays the local logger.
2. **What leaves the Mac:** the error and its stack trace, the app version, the macOS version and the user id. Never the email, transcripts, audio, screenshots, prompts or LLM answers. The privacy policy (WhisperAPP) gets one sentence saying so.
3. **Opt-out:** reports go out automatically, on by default; a switch in Settings turns them off.
4. **Breadcrumbs:** the names of the steps before an error (for example "started Listen", "opened Ask") go with it, never their content. Other logs stay local.
5. **Only packaged builds send.** `pnpm dev` sends nothing (errors show in the terminal through `pino-pretty`), unless a setting turns it on on purpose to test the sending.
6. **No log file** on the user's Mac.
7. **When:** before the release (step 9); main and preload are already TypeScript.

To check while building: Better Stack's docs list the Sentry JavaScript SDK but do not name Electron, and say nothing about native crash minidumps from Electron. Test both on the first packaged build and report what arrives.

## Comments

Opened 2026-11-28 at the owner's request, during steps 2 and 3.

2026-12-12: built in WhisperV2 #93 (`src/main/error-reports/`, the Settings switch, the DSN from the `ERROR_REPORTS_DSN` secret through `MAIN_VITE_ERROR_REPORTS_DSN`, see `docs/agents/release.md`). The privacy policy sentence is in WhisperAPP #149. Still to do: the owner creates the "Whisper Desktop" Errors app and adds the secret. The first packaged build then shows whether Better Stack accepts Electron events and minidumps, which its docs do not cover.
