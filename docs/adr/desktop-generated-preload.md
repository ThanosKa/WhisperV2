# Desktop IPC: a generated preload, committed to git

Status: proposed

## Context

The preload exposed `window.api` by hand: one method per invoke or send channel, each calling a typed `invoke` or `send` whose channel had to be a key of `src/shared/ipc-channels.ts`. `tests/unit/ipc/register-ipc.test.ts` already failed when main registered a channel that was not in the list, missed one, or registered one twice. What it did not give: a typecheck error for a channel without a handler, and a channel took three edits (the list, the handler, the preload method) with positional arguments repeated in each.

## Decision

- `scripts/generate-preload.js` reads the channel keys of `src/shared/ipc-channels.ts` with the TypeScript parser and writes `src/preload/channel-api.generated.ts`: for each invoke or send channel `feature:kebab-action`, `window.api.<feature>.<camelCase action>` calls `invoke`/`send` (no payload) or `invokeWith`/`sendWith` (one payload), typed from the list by `src/preload/channel-call.ts`. A method forwards its payload and nothing else, so `onClick={window.api.settings.hide}` sends no click event. The payload is one value, an object except for `app:open-external`, which takes the URL string. The file is committed; `tests/unit/preload/channel-api-generated.test.ts` fails when it is stale.
- Each feature's `*-ipc.ts` returns its handler map, and `register-ipc.ts` checks the union of the maps with `satisfies IpcHandlers`, so a channel without a handler fails the typecheck.
- Events are not methods: `window.api.events.on` takes any channel in the generated `eventChannels` list and refuses the rest.

## Considered options

We built three throwaway versions and asked the TypeScript language service what a reader of `window.api.ask` sees:

- A runtime builder that maps the list to methods when the preload loads. Errors and completions were the same, but hover showed an opaque mapped type, go-to-definition on a method found nothing, and the preload had to import the zod schemas at run time.
- A generated file with each method written out as a function. Hover named the channel but not the payload.
- Generated calls to typed helpers (chosen). Hover shows the payload, `api.ask` lists every method, and go-to-definition lands on the line holding the channel string.

## Consequences

- Hard to reverse: the method name comes from the channel name, so every renderer call site follows the channel list. Going back to hand-written methods, or to other method names, means a codemod over every call site again. Renaming a channel renames its method. Renames go through `scripts/codemods/ipc-channels.js`, which also rewrites the renderer call sites.
- A branch that adds a channel must rerun `pnpm generate:preload`; a rebase that touches `ipc-channels.ts` must too. Conflicts in the generated file are resolved by regenerating, never by hand.
