# Desktop IPC: a generated preload, committed to git

Status: proposed

## Context

The preload exposed `window.api` by hand: one method per channel, each calling `ipcRenderer` with a channel string. Adding a channel meant three edits (the list in `src/shared/ipc.ts`, the handler, the preload method), and nothing checked that every channel had a handler or that a preload string matched the list.

## Decision

- `scripts/generate-preload.js` reads the channel keys of `src/shared/ipc.ts` with the TypeScript parser and writes `src/preload/channel-api.generated.ts`: for each `feature:kebab-action` channel, `window.api.<feature>.<camelCase action>` is `invoke("feature:action")` or `send("feature:action")`, typed from the list by `src/preload/channel-call.ts`. The file is committed; `tests/unit/preload/channel-api-generated.test.ts` fails when it is stale.
- Each feature's `*-ipc.ts` returns its handler map, and `register-ipc.ts` checks the union of the maps with `satisfies IpcHandlers`, so a channel without a handler fails the typecheck.
- Events are not methods: `window.api.events.on` takes any channel in the generated `eventChannels` list and refuses the rest.

## Considered options

We built three throwaway versions and asked the TypeScript language service what a reader of `window.api.ask` sees:

- A runtime builder that maps the list to methods when the preload loads. Errors and completions were the same, but hover showed an opaque mapped type, go-to-definition on a method found nothing, and the preload had to import the zod schemas at run time.
- A generated file with each method written out as a function. Hover named the channel but not the payload.
- Generated calls to two typed helpers (chosen). Hover shows the payload, `api.ask` lists every method, and go-to-definition lands on the line holding the channel string.

## Consequences

- The method name comes from the channel name, so renaming a channel renames its method. Renames go through `scripts/codemods/ipc-channels.js`, which also rewrites the renderer call sites.
- A branch that adds a channel must rerun `pnpm generate:preload`; a rebase that touches `ipc.ts` must too. Conflicts in the generated file are resolved by regenerating, never by hand.
