# 14: Ask model, effort and context ring

Status: open
Type: task
**Model:** Opus (Ask state crosses main and renderer)
Blocked by: 10

## What to build

- The Ask composer shows the chat's model with its version, from the labels in `src/shared/agent-contract.ts` ("Sonnet 5.5"), and its effort level. Choosing them stays in the AI picker; they already reach the server.
- A context ring next to the composer: how full the chat is before it is compacted. The value is the same estimate `src/main/ask/ask-loop.ts` already uses to decide compaction (`inferredTokens` over the model's threshold), sent to the Ask window with the chat state. A tooltip says it in words ("62% of this chat's memory used").
- No thumbs up or down.

## Done when

- `pnpm check` passes.
- A unit test proves the ring's percent matches the compaction estimate and resets after a compaction.
- The owner runs the Ask screenshot test alone and approves it.

## Comments
