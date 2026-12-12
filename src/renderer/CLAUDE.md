# Renderer

The Electron windows, in React. Main owns the windows and all state; a renderer folder only draws what main sends and tells main what the user did. Look and values: `DESIGN.md` in this folder (read it before any styling change).

## Layout

- One folder per window: `header`, `ask`, `listen`, `settings`, `plan`, `screenshot`, `recovery-toast`. Each has `index.html` (one electron-vite entry, listed in `electron.vite.config.mjs`), `main.tsx` (calls `mountWindow`), the window component and its `.css`. A new window means a new folder, a new entry there, its entry in `src/main/window/window-catalog.ts` and its name in `src/shared/window-name.ts`; there is no router.
- `*-state.ts` and `*-text.ts` files hold the window's logic as pure functions (reducers, parsing, formatting) with no React. The unit tests in `tests/unit/renderer/` call them directly; keep logic there, not in the component.
- `shared/` is for code used by two or more windows: `mount-window.tsx`, `hooks/use-ipc-event.ts`, `markdown/`. Code used by one window stays in that window's folder.
- `audio/` is audio capture as plain TypeScript. `audio/worklet/` runs in the AudioWorklet global scope and has its own `tsconfig.json`, which is why `pnpm typecheck` runs three renderer-side projects (five with the audio capture and markdown tests).
- `styles/theme.css` is the only place for Whisper's values; `styles/tailwind.css` loads Kosmos and the glass and names the theme tokens for Tailwind.

## Talking to main

- Everything goes through `window.api.<feature>.<method>` (`ask`, `listen`, `settings`, ...), typed from `src/shared/ipc-channels.ts` through `src/preload/window-api.d.ts`. A window makes no network call: WhisperAPP and Soniox are main's business.
- Events from main: `useIpcEvent({ channel, listener })`, the only way a component listens. It unsubscribes on unmount, and the listener always sees current props and state.
- Mount every window with `mountWindow`, which flushes the first render synchronously on purpose. Main sends a new window its first state right after `did-finish-load`, and an event sent before a listener exists is lost, so the first render happens at once.
- A window keeps view state only (`useState`, `useReducer`; no store library) and shows what main's events and replies say. Anything that must outlive the window lives in main.
- Window heights are the window's job: `ask` and `listen` measure their content and call `window.api.<feature>.adjustWindowHeight`, the header calls `header.resize` with the size for its current kind.

## Audio capture

- Capture runs outside React, in `audio/capture.ts` (`createAudioCapture({ platform, media })`). The Listen window only wraps it in `listen/use-audio-capture.ts`, passing the platform and `navigator.mediaDevices`: one capture for the window's life, started and stopped by main's `listen:change-capture-state` event.
- Each Start holds everything it opens (streams, audio contexts, worklet nodes, macOS `SystemAudioDump`), and Stop releases all of it. Open a stream or context only through `openStream` and `openContext`, which register it; a resource opened any other way stays open after Stop, as the Linux microphone did.
- `tests/unit/renderer/audio/capture.test.ts` runs all three platforms against a fake `media` and fake Web Audio, with the real echo canceller. Those tests have their own `tsconfig.json` (the renderer's DOM settings), which `pnpm typecheck` also runs.
- Chunks are 100 ms of 16 kHz mono PCM (`PCM_FORMAT` in `src/shared/pcm-format.ts`, which main's Soniox stream and `SystemAudioDump` reader use too), sent to main with `window.api.audio.sendMicAudio` and `sendSystemAudio` as base64. The two streams, `me` (microphone) and `them` (system audio), stay separate all the way to the speech-to-text service.
- The branches differ per platform: macOS gets system audio from the native `SystemAudioDump` binary through main (`startMacosSystemAudio`, then `audio:system-audio-data` events), Windows from `getDisplayMedia` loopback, Linux has only the microphone and asks for nothing else. Check all three branches when you change capture.
- The microphone passes through the echo canceller (`audio/echo-cancellation.ts`, plain TypeScript on `audio/fft.ts`): an adaptive filter that learns 100 ms of the speaker-to-microphone echo, then a gain that turns down what echo is left. `audio/echo-reference.ts` feeds it: system audio goes on the microphone's sample timeline by arrival, and each 100 ms of microphone is cancelled against the system audio 40 ms ahead of it, waiting for that audio (at most 300 ms, never once system audio stops). `tests/unit/renderer/audio/echo-cancellation.test.ts` measures the filter on a simulated call (echo removed, near-end voice kept, cost per 10 ms); `echo-reference.test.ts` measures the whole path with system audio on time, late, jittered and slipping, and `ECHO_BENCH=1` prints it against the old latest-chunk pairing. Without the cancel, speaker output returns on `me` and shows up twice in the transcript.
- `audio/log.ts` is the audio code's logger (`[audio]` prefix). `no-console` is off in `src/renderer`.

## Components and styling

- Tailwind only, plus each window's `.css` for page styles. Every color, shadow, radius, font size, duration and easing is a theme token, never a literal: `tests/unit/renderer/theme.test.ts` fails on a new literal, and checks that `DESIGN.md` records every token and that `tailwind.css` names every token. A new token goes in `theme.css`, `tailwind.css` and `DESIGN.md` in the same change.
- Tailwind's own colors, radii, type and shadows are cleared, and its preflight is not imported, so windows draw on browser defaults; a global reset would move pixels in every window.
- Kosmos is the component source (`@kosmos` in `packages/ui/components.json`, installed with the shadcn CLI into the shared package `packages/ui`, `@whisper/ui`, shared with the dashboard). `tailwind.css` loads `styles/theme-reset.css` (clears Tailwind's namespaces), Kosmos's `kosmos.css` with the Soft preset, `packages/ui/styles/glass.css`, then `theme.css`. Every window's `<html>` has `class="dark"`, so Kosmos's names (`--background`, `bg-background`, `rounded-lg`, `text-body`, ...) hold Soft's dark values. Where Kosmos uses a name, Whisper's value sits in `theme.css` under an `old-` form (`bg-old-background`, `rounded-old-lg`, `text-old-body`, `duration-(--transition-duration-old-fast)`) for today's controls; delete one when nothing reads it. `font-sans` stays the system font and `font-mono` is Geist Mono. Add a component with the CLI before writing one by hand, and keep a look that tokens cannot give in the window's own folder. The registry URL needs a local Kosmos server; `DESIGN.md` says how to run it.
- A window's outer shell carries `data-glass="shell"` (header, Ask, Listen, Screenshot) or `data-glass="solid"` (Settings, Plan, recovery toast) and no background, border, shadow or blur of its own. The glass reads one variable, `--glass-transparency` (0 to 100, default 55); `DESIGN.md` has the mapping.
- Markdown goes through `shared/markdown` (`react-markdown`, `remark-gfm`, `remark-breaks`). Raw HTML in a reply renders as text (`rehypeHtmlAsText`), since model output is untrusted, and an image renders as a link to it, since the windows' CSP blocks remote images. `tests/unit/renderer/markdown/` renders it, with the renderer's `tsconfig.json`.
- `tests/unit/renderer/imports.test.ts` fails when a renderer file imports from outside `src/renderer`, `src/shared` or a package. The renderer cannot import from main or preload; share a type by moving it to `src/shared`.
- `@renderer/` is the alias for `src/renderer/`.
