# Smarter Insights: answer the other side's question at once, and use the whole Personalization

Status: open
Label: ready-for-agent
Repos: WhisperV2 (desktop, dashboard) and WhisperAPP (prompt versions). Ships in desktop 2.0.0.
Tickets: `issues/`.

## Problem Statement

Whisper helps during a live call, when the user has no time to type or search. Today it misses the moment that matters most:

- When the other side asks a question ("What is your price for 50 rooms?"), the Insights wait until about three fresh lines have gathered. By the time the points and Pills appear, the conversation has moved on.
- Even then, a Pill only names the topic ("❗ Objection: Price"). To get words to say, the user must click it and wait for Ask.
- The user's Personalization (the text they append to a Preset in the dashboard) is silently cut. The desktop keeps only the first 100 words of the Preset text and the Personalization together; the Preset text alone takes 32 to 72 words, so in School only about 28 words of the user's text reach the model, and in the other Presets about 60. The user never learns this.
- The Session summary never sees the Personalization, so names the transcription gets wrong (a company, a product, a client) stay wrong in the summary.
- The Personalize page asks for "custom instructions" with "Answer in Greek" as its only example, so users do not know they can tell Whisper who they are, what they sell, their prices or their site.

## Solution

- When the other side asks a real question, an Analysis round runs at once (a Question round), not after three lines. Filters keep fillers ("ε, ξέρεις;") and rapid bursts out.
- A Question round also writes a Reply: one ready sentence at the top of the Listen window that the user can say as it is ("Say: €49 a month, 14 days free"). It works in every Preset (an answer to a lecturer's question in School, a step in Customer Support, and so on). The Pills stay; clicking one still opens Ask for the full answer.
- Ordinary rounds every ~3 lines stay exactly as they are.
- The whole Personalization reaches the model, in Insights, in Ask and in the Session summary. The Preset text is never cut.
- The Personalize page gets a clearer label, placeholder and hint, so users write facts about themselves as well as instructions.

## User Stories

1. As a salesperson on a call, I want help to appear the moment the buyer asks a question, so that I can answer before the pause gets awkward.
2. As a salesperson, I want a ready sentence I can say as it is, so that I do not have to read a list and compose an answer mid-call.
3. As a salesperson, I want the ready sentence to use my real prices and product names from my Personalization, so that it is not generic advice.
4. As a student in a lecture, I want the answer to the lecturer's question at the top of the Listen window, so that I can follow along or answer.
5. As a support agent, I want the next step to tell the customer when they ask "how do I...", so that I resolve the issue faster.
6. As a meeting participant, I want a suggested reply when a colleague asks me something directly, so that I am not caught off guard.
7. As a recruiter, I want a reply when the candidate asks about salary or the role, so that I answer consistently.
8. As any user, I want fillers like "you know?" or "right?" to be ignored, so that the Listen window does not flicker with useless replies.
9. As any user, I want at most one Question round in a short time, so that a burst of questions does not spam me or burn my Credits.
10. As any user, I want only one Reply on screen, the newest, so that old replies do not pile up.
11. As any user, I want my own questions ("me") never to start a Question round, so that Whisper does not answer myself.
12. As any user, I want the usual points and Pills to keep updating every few lines as today, so that nothing I rely on changes.
13. As any user, I want to click a Pill for the full answer as today, so that I can still get a detailed, web-backed answer from Ask.
14. As any user, I want the Reply to disappear or be replaced when the next round has no Reply, so that a stale reply does not mislead me.
15. As a user who wrote a long Personalization, I want all of it to reach the model, so that the details I wrote are used.
16. As a School user, I want my Personalization not to lose most of its words to the long School Preset text, so that the Preset I picked does not punish me.
17. As a user, I want the dashboard to stop me at its length limit when I save, so that what I see saved is what the model gets.
18. As a user, I want the Personalize page to show me what to write (who I am, what I sell, prices, my site, how I want answers), so that I fill it with useful facts.
19. As a user, I want the Session summary to spell my company, products and clients as I wrote them in my Personalization, so that the summary is correct even when the transcription is not.
20. As a user, I want Ask to receive my whole Personalization too, so that its answers use the same facts as the Insights.
21. As a user on an old desktop build, I want my app to keep working after the server update, so that the release does not break me.
22. As a user switching Preset mid-session, I want the new Preset's Personalization used from the next round, so that the change takes effect.
23. As a user with no Personalization, I want everything to work as before, so that the feature costs me nothing.
24. As a user, I want a Question round to cost the same as any Analysis round, so that I understand what I pay for.
25. As the owner, I want evals showing the Personalization changes answers, so that we know it helps rather than assume it.
26. As the owner, I want evals on noisy transcripts counting false Question rounds, so that we can tune the filters before release.
27. As the owner, I want evals on the Reply in all five Presets, so that the sentence is short, sayable and correct across Presets.

## Implementation Decisions

### Question round (desktop, Insights service)

- A transcript line starts a Question round when all of these hold:
  - its Audio stream is "them";
  - it ends with a question mark: `?`, `;` (Greek), `;` (U+037E) or `？`;
  - it has at least 4 words;
  - at least 10 seconds passed since the last round started (Question or ordinary).
- Otherwise the line is handled as today, by the existing smart trigger.
- A Question round is an ordinary Analysis round in every other way: it takes the fresh lines since the last round, gets the next round number, is saved in `session_insights`, and resets the fresh-line count the ordinary trigger uses.
- The Insights service gains a clock dependency so the 10-second rule is testable.
- The question line itself is sent to the server marked as the question to reply to (a separate block in the user message next to `<previous>` and `<transcription>`).
- The thresholds (4 words, 10 seconds) live with the other tuning values so evals can tune them.

### Reply

- A new answer section, `reply`, holding one sentence. Only a Question round asks for it; the model may leave it out when no useful reply exists.
- The analysis reader maps it to a new optional field on an Analysis. The Listen window shows it above the points, styled apart from Pills, and replaces it on every new round (an ordinary round clears it).
- The Reply is saved with its round, so a resumed Stranded session shows the same state.

### Prompt versions (WhisperAPP)

- No desktop build sends the `/api/agent` prompt versions yet: desktop 1.7.0 still calls the old chat endpoints, and the agent endpoint is not on the server's main branch. So, until 2.0.0 ships:
  - the unused v1 versions (`ask-v1`, `listen_analysis-v1`, `summary-v1`) are deleted with their pins and tests;
  - this work edits `listen_analysis-v2` and `summary-v2` in place and re-pins them, instead of adding v3;
  - the rule "change a shipped version only by adding a new one" starts at the 2.0.0 release, and the WhisperAPP doc that states it says so.
- The old chat endpoints stay for 1.7.0 users.
- `listen_analysis-v2` gains the `reply` section: when a question block is present, write one sentence the user can say as it is, in the conversation's language, grounded in the transcript and the role, at most about 25 words, no hedging, no lists.
- `summary-v2` gains the user's Personalization as context about the user (names, products, clients), not as a role. Only the Personalization goes to the summary, not the Preset text.
- Deploy order: WhisperAPP with these prompts goes live before desktop 2.0.0 ships.

### Personalization length

- The 100-word cut on the role goes away. The role is the Preset text in full plus the Personalization in full.
- The Personalization keeps its 2,000-character limit, now enforced on save by the dashboard API as well as in the page, from one shared constant. The Preset text plus 2,000 characters stays well under the server's 8,000-character role limit.
- Ask's role comes from the same choice, so it gets the whole text with no extra change.

### Session summary

- The summary request carries the session's Personalization (from the Preset chosen for the session). With none, the request is as today.

### Personalize page (dashboard)

The read-only Role block stays. The textarea label, placeholder and hint change:

```
Tell Whisper about you
┌──────────────────────────────────────────┐
│ I sell booking software for hotels,      │
│ €49/month, 14-day free trial. Site:      │
│ acme.com. Keep answers short, in Greek.  │
└──────────────────────────────────────────┘
Who you are, what you sell, prices, names to spell right, and how you want answers.
```

## Testing Decisions

- Test behaviour through the highest existing seams, with fakes only at the edges (the listen agent, the clock, the windows recorder). Assert on what is sent and what is shown, never on private helpers.
- Desktop, Insights service (`createInsightsService` with a fake listen agent and the windows recorder):
  - a "them" question starts a round at once;
  - "me" questions, short fillers and lines without a question mark do not;
  - a second question within 10 seconds does not;
  - the question block is in the request;
  - a `reply` section is shown, and the next ordinary round clears it;
  - the role sent contains the whole Personalization for every Preset, including School.
  - Prior art: the smart-trigger, analysis-rounds and summary-pills unit tests.
- Desktop, analysis reader: `reply` is read, and a missing or empty one gives no Reply. Prior art: the summary-pills test.
- Desktop, Session summary (`createSessionSummary` with a fake listen agent): the Personalization is in the request when set and absent when not.
- Dashboard API: a save over the limit is refused; at the limit it is accepted. Prior art: the dashboard route tests.
- WhisperAPP, prompt versions: the v1 versions are refused by the contract; the changed v2 versions build, are re-pinned by hash, and reject a mismatched kind. Prior art: the prompt-versions tests and the pins file.
- Evals (WhisperAPP Listen evals; Sonnet and Haiku as background subagents, graded by the orchestrator, no API spend):
  - Personalization on and off: answers use the given facts;
  - noisy transcripts: count false Question rounds;
  - the Reply across the five Presets: short, sayable, correct, in the conversation's language.

## Out of Scope

- A prompt before Listen starts asking what the meeting is about (rejected: it slows the moment the call starts).
- Splitting the Personalization into separate "facts" and "instructions" fields (rejected: confusing; the model tells them apart).
- Web search or web fetch in Insights (too slow and costly for a round every few lines).
- Reading a site the user writes in the Personalization (later, after 2.0.0).
- Memory across sessions.
- Opening Ask automatically on a question.
- A second trigger for Recruiting ("the candidate finished a long answer").

## Further Notes

- Verify on a real Soniox transcript (model `stt-rt-v6`, English and Greek) that lines end with a question mark as expected; the question filter depends on it. If Greek comes out with `;` or no mark, adjust the filter before building on it.
- Industry practice (vendor pages, not measurements) points to event triggers, such as a question, a competitor's name or "too expensive", on top of interval updates; this spec adds only the question trigger.
- The version number becomes 2.0.0 at release; that is the release step's job, not this spec's.
