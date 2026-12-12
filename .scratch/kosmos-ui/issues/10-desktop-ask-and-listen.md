# 10: Ask and Listen

Status: open
Type: task
**Model:** Opus (the two windows used during a call, where streaming answers and live transcript must stay smooth)
Blocked by: 08

## What to build

- Ask: `prompt-composer` for the question, `assistant-message` around Whisper's markdown for the answer, `button` in the header.
- Listen: the transcript shows "me" lines as bubbles on the right and "them" lines on the left, like a chat. Summary lines on Kosmos tokens, `panel` for the summary, `select` for the Whisper Preset picker. Check that the `select` list fits inside the Listen window at its smallest size.
- `shared/failure-notice.tsx`: `alert`. `shared/markdown/` keeps its code and takes its colors from tokens.
- Delete the rules in `ask/ask.css` and `listen/listen.css` that Kosmos replaces.

## Done when

- `pnpm check` and `pnpm test:integration` pass.
- The owner runs the ask and listen screenshot tests alone and approves the new images.

## Comments
