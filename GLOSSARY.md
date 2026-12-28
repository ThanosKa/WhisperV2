# WhisperV2

The Whisper desktop app and its local dashboard. These are the words the code, tests and docs use.

## Language

**Dashboard**:
The local web app (`whisper_web/`) that the desktop shows inside its header window and that the main process serves on a localhost port. It is not a deployed site.
_Avoid_: web app, frontend, website

**Signed-in user**:
The person the desktop is signed in as, as the dashboard reads it once per page load from `GET /api/me` (`whisper_web/lib/signed-in-user.tsx`). The dashboard keeps no user of its own. In main it is `auth.currentUser()` (`src/main/auth/current-user.ts`).
_Avoid_: auth user, session user, profile

**No desktop**:
The dashboard opened in a plain browser tab, where nothing answers `/api/me` (404). It shows only the login page, which asks the user to open the desktop app.
_Avoid_: web mode, webapp mode

**Audio stream**:
One of the two live audio feeds the desktop transcribes: the microphone (`me`) or the system audio (`them`). Not the LLM stream route.
_Avoid_: channel, track, source

**Channel**:
One named IPC message kind between a window and main, `feature:kebab-action` (`listen:change-session`), listed with its payload schema in `src/shared/ipc-channels.ts` as an invoke, a send or an event. Not an audio stream.
_Avoid_: IPC event (for invoke and send), route, message type

**PCM chunk**:
100 ms of one audio stream as 16 kHz mono signed 16-bit PCM (`PCM_FORMAT`, `src/shared/pcm-format.ts`), base64 on its way from the renderer to main and raw from main to Soniox. On macOS the system audio skips the renderer: `SystemAudioDump` hands main raw PCM in this format, which main cuts into chunks itself.
_Avoid_: frame (the echo canceller's 10 ms unit), buffer

**Lease**:
Permission to transcribe a set number of seconds on each audio stream, issued by WhisperAPP. Defined in `../WhisperAPP/GLOSSARY.md`.

**Plan**:
The signed-in user's WhisperAPP plan (Free, Pro, Pro Plus or Ultra), as `src/shared/plan.ts` parses it from WhisperAPP's profile (`planOf`). A plan sets which models the user may pick (`allowedModels`) and how many **Credits** it brings; the desktop shows the Credits balance, never a daily-limit count (only a notice when WhisperAPP stops transcription for the day), and none is unlimited. A profile whose plan name it cannot read gives no plan (`null`, a neutral "Your plan" label with no pricing link), so a paid plan never shows the upgrade.
_Avoid_: tier, subscription, unlimited

**Credit**:
The one unit the signed-in user pays in for every AI answer and every second of listening time, from one balance that WhisperAPP keeps; 1 Credit is €0.01. A **Plan** brings Credits each month (Free: once, at sign-up), and one-time packs add more. The desktop shows the balance and what each answer cost as WhisperAPP reports them, and never prices a call itself.
_Avoid_: quota, tokens, usage limit, allowance

**Pill**:
A suggested question the Listen window shows as a button, which asks Ask when clicked. A summary analysis writes most of them as a prefix and its own words (`❗❗ Objection: Price is too high`); the rest are fixed prompts (`✨ What should I say next?`). Both live in `src/shared/summary-prompts.ts`. A Pill is this text and its button, not the rounded pill shape of the header and its buttons.
_Avoid_: action pill, chip, suggestion

**Keybind**:
The keys that run one desktop action, such as `toggleVisibility` on Cmd+\\ (`KEYBINDS`, `src/shared/keybinds.ts`). Main registers them and every window draws its key caps from the same list. They are fixed: the user cannot change them.
_Avoid_: hotkey, accelerator (Electron's string form of a keybind, `accelerator()`)

**Shortcut**:
A keybind main has registered with the OS (`globalShortcut`, `src/main/shortcuts/`), so it works while another app has focus. Main registers them again when Show / Hide toggles the windows and when the header state changes; if the header is hidden then, only Show / Hide is registered. A macOS app-hide does not register again. A key another app holds is logged and skipped.
_Avoid_: hotkey

**Migration**:
One numbered step that changes the desktop database's schema, in `src/main/db/migrations/`; the last one applied is the database's version (`PRAGMA user_version`). Not WhisperAPP's SQL migrations.
_Avoid_: schema sync, schema update

**Preset**:
One of the five analysis roles (School, Meetings, Sales, Recruiting, Customer Support) the user picks in the Listen window; the latest choice applies everywhere at once, even during a meeting: Insights, the Session summary and the Ask chats opened from a Pill (`current()` in `src/main/presets/presets.ts`). An Ask chat opened again from the past chats keeps the Preset it was asked with until the user picks another one. It picks the WhisperAPP profile (`sales_analysis`, ...) and the role text. The presets are constants in `src/main/presets/default-presets.ts`; a user can only append their **Personalization** to one, stored per user. There are no custom presets.
_Avoid_: profile (that is WhisperAPP's name for the prompt set a preset selects), prompt preset

**Personalization**:
The text a user writes for a Preset on the dashboard's Personalize page: facts about themselves (who they are, what they sell, prices, names) and how they want answers. The model gets it whole: after the Preset's own text in Insights and in Ask, and alone, as context about the user, in the Session summary and when a question is typed in Ask without a Preset. The current Preset's text is read each time the model is asked.
_Avoid_: append text, custom instructions, role (the role is the Preset text and the Personalization together, as the model gets it)

**Listen session**:
One recording from Listen to Done, kept as a `sessions` row of type `listen`. In main it is a state machine (`src/main/listen/listen-session.ts`): `idle`, `stranded`, `opening`, `starting`, `listening`, `paused`, `finishing`, `closing` (after quit or a transcription stop, out of Credits or today's limit, until the streams close and the last words are saved; the session stays open), `leaving` (after the account changed, until the streams close: the last words are saved in the first user's session and shown to nobody, and nothing said in it reaches the next user; the session stays open, unless Done was already pressed). The header's buttons are its named actions: Listen is `start`, Stop is `pause` (capture stops; the lease runs to its end and no next one is taken), Resume is `resume` (on the same lease, or on a new one when it has ended), Done is `finish` (the lease ends, the session summary is written, then the session ends). Main tells the header and the Listen window the same Listen state, `beforeSession`, `inSession` or `paused`, and they only draw it.
_Avoid_: call, meeting (for the record), recording state

**Stranded session**:
A Listen session with transcripts that never ended, because the app quit or crashed during it or before its Done summary was written. At the next start the recovery toast offers the latest one, to resume it (same session, a new lease) or finalize it (write its session summary, then end it at its last transcript line, so the time until the finalize does not count). Any older one, or one with nothing said, is ended at that start at its last transcript line, or its start.
_Avoid_: orphan session, crashed session

**Analysis round**:
One LLM analysis of the conversation so far during a Listen session, saved in `session_insights` with its round number. Rounds go on from the last saved one when a stranded session is resumed.
_Avoid_: insight run, summary round

**Question round**:
An Analysis round that starts at once because the other side asked a real question, instead of waiting for the usual few fresh lines. Only a Question round asks for a Reply.
_Avoid_: fast lane, instant round, question trigger

**Reply**:
One ready sentence the Listen window shows above the points after a Question round, for the user to say as it is. The next round replaces or clears it; it is not a Pill.
_Avoid_: suggested answer, ready phrase, quick answer

**Session summary**:
The one `summaries` row of a finished session, written at Done or finalize (`src/main/listen/summary/session-summary.ts`): the LLM's meeting summary (model `comprehensive_summary`); when that fails, the latest analysis round's points as key points with no action items (model `latest_insights`); with no analysis round either, a placeholder ("Meeting recorded", model `comprehensive_summary`) when the LLM answered but not in JSON, and no row when the LLM gave no answer. Only the LLM's own summary renames the session.
_Avoid_: comprehensive summary (that is the WhisperAPP profile that writes it)

**Conversation**:
One Listen or Ask session together with everything it recorded: transcript lines, ask turns (a question or an answer in Ask, as the person saw it), its Ask chats, the summary and the live insights. `src/main/db/conversations.ts` records and reads them, and removing one removes all of it. Deleting an Ask chat removes only that chat, never its conversation's recording. The dashboard lists conversations; the Ask window lists Ask chats.
_Avoid_: session data, related data, activity (the dashboard page's name, not the thing)

**Ask chat**:
One thread of Ask questions inside a conversation, as the model sees it: every request message exactly as sent and every answer's content exactly as returned (thinking with its signature, tool calls and results), append only, plus the first effort, prompt version, Preset and role text fixed at its first request, so a chat opened again goes on as if it had never closed, whatever Preset is chosen now. Its model is the last one chosen in Ask: choosing another keeps the chat, an answer on its way ends with the model it started with, and the next question sends the whole chat to the new one, whose first answer reads nothing from the cache. When the plan no longer allows that model, the chat goes on with the one the server names. A question asked with another effort than the one before it carries that effort. `src/main/db/ask-chats.ts` keeps it (tables `ask_chats`, `ask_chat_messages`, and `ask_chat_turns` for each question and answer as the person saw them, with the steps Claude took: what it searched and read); the desktop asks for a compaction before a question when its inferred size (UTF-8 bytes / 3) passes the model's limit, and once more, then asks the question again, when the server answers `context_full`; after a compaction, only the messages from the compaction on are sent again. Ask's composer shows that size against the limit as the Context ring. A conversation can hold several; New chat starts another. Each has its own title and last activity: the title is the first words of the question, then the one Claude Haiku writes after the first answer (Whisper pays, not the person's Credits), and a title the person typed is never replaced. The Ask window's sidebar lists them, those made during a recording included, and opens, renames, searches and deletes them. Chats from before the sidebar are not listed.
_Avoid_: thread, history (alone), session

**Error report**:
What the desktop sends to Better Stack when something fails in a packaged build: the error or crash message, its stack trace, the app and macOS versions, the user id and the names of the steps before it. Never content (transcripts, audio, screenshots, prompts, answers). The user can turn it off in Settings.
_Avoid_: crash log, telemetry
