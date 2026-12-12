# 14: Ask model, effort and context ring

Status: claimed
Type: task
**Model:** Opus (Ask state crosses main and renderer)
Blocked by: 10

## What to build

- The Ask composer shows the chat's model with its version, from the labels in `src/shared/agent-contract.ts` ("Sonnet 5.5"), and its effort level. Choosing them stays in the AI picker; they already reach the server. They show once, in the composer, not on each answer: a chat's model is fixed, so a label per answer repeats the same words (owner's decision). Answers are headed "Whisper" only.
- A context ring next to the composer: how full the chat is before it is compacted. Use the Kosmos `prompt-composer`'s `context` prop, which draws the `usage-meter` ring. The value is the same estimate `src/main/ask/ask-loop.ts` already uses to decide compaction (`inferredTokens` over the model's threshold), sent to the Ask window with the chat state. The label says "Context", never "memory", and in words: "62% of context used. At 100% the earlier messages are summarized automatically."
- Compaction stays automatic, as in Claude Cowork. No slash commands (`/clear`, `/compact`): nobody types commands during a call. A visible "New chat" button in the Ask header starts a new chat (the `ask:new-chat` channel exists). Compaction never hides messages: the person and the dashboard still see every question and answer.
- No thumbs up or down.

## Done when

- `pnpm check` passes.
- A unit test proves the ring's percent matches the compaction estimate and resets after a compaction.
- The owner runs the Ask screenshot test alone and approves it.

## Comments

- 2026-12-12, agent: claimed. Branch `feat/ask-model-and-context-ring` from `dev`. Main sends the open chat (its model, effort and context used) with the Ask state; the composer shows that label and a Context ring.
- 2026-12-12, agent: the ring is Ask's own (`src/renderer/ask/context-ring.tsx`), in the composer's `tools` slot, not Kosmos `usage-meter` through the `context` prop. `usage-meter`'s trigger shows tokens ("45% · 90K / 200K") and opens a breakdown popover with "Near limit" badges, which the ticket's wording rules out and Whisper has no data for; it also needs Popover and Badge, which `packages/ui` does not have. It copies only the ring's drawing, with a `tooltip` for the sentence. If Kosmos gains a ring-only meter, swap it in.
- 2026-12-12, agent: PR #121 into `dev` (https://github.com/ThanosKa/WhisperV2/pull/121). Screenshots in `.scratch/kosmos-ui/ask-context-proof/shots/`. Left for the owner: running the Ask screenshot test alone.
