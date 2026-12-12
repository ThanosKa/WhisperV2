---
version: alpha
name: Whisper Desktop
description: "A dark, translucent overlay: smoky glass panels over the desktop, white text at a few opacities, thin white edges, small blue accents, system type, soft corners and quick, plain motion."

colors:
  glass-shell: "#15171c8c"
  glass-solid: "#15171cd9"
  foreground-soft: "#e5e5e7"
  white-a15: "#ffffff26"
  white-a80: "#ffffffcc"
  black-a15: "#00000026"
  black: "#000000"
  gray-500: "#6b7280"
  system-blue-a80: "#007affcc"
  system-blue: "#007aff"
  green-28a745-a30: "#28a7454c"
  green-500-a85: "#22c55ed9"
  red-400: "#f87171"
  red-500-a10: "#ef44441a"
  red-500-a20: "#ef444433"
  red-500-a30: "#ef44444c"
  syntax-comment: "#6272a4"
  syntax-cyan: "#8be9fd"
  syntax-foreground: "#f8f8f2"
  syntax-gold: "#ffd700"
  syntax-green: "#50fa7b"
  syntax-orange: "#ffb86c"
  syntax-pink: "#ff79c6"
  syntax-purple: "#bd93f9"
  syntax-yellow: "#f1fa8c"

typography:
  caption:
    fontFamily: system-ui
    fontSize: 12px
    fontWeight: 500
  small:
    fontFamily: system-ui
    fontSize: 13px
    fontWeight: 500
  body:
    fontFamily: system-ui
    fontSize: 14px
    fontWeight: 400
  label:
    fontFamily: system-ui
    fontSize: 11px
    fontWeight: 500
  code:
    fontFamily: Geist Mono
    fontSize: 11px
    fontWeight: 400

rounded:
  window: 7px

spacing:
  unit: 4px

components:
  header:
    backgroundColor: "{colors.glass-shell}"
    typography: "{typography.small}"
---

# Whisper Desktop

The look of the Electron windows in `src/renderer`: the header bar, Ask, Listen (transcript and summary), Settings, the Plan menu, the Screenshot view, the permission setup and the recovery toast. The values below are today's; this file records them and does not change them.

**Kosmos owns the role names; the theme file keeps today's values.** The windows load Kosmos (`packages/ui/styles/kosmos.css`, the Soft preset, dark through the `dark` class every window's `<html>` carries), so `--background`, `--foreground`, `--border`, `--radius-lg`, `--text-body`, `--transition-duration-fast` and the other Kosmos names hold Soft's dark values, which Kosmos components read. Whisper's own values live in `src/renderer/styles/theme.css`: where Kosmos uses a name, under an `old-` form (`--transition-duration-old-fast`), and under Whisper's own names elsewhere. Controls that are not Kosmos components yet read the `old-` tokens; delete an `old-` token when nothing reads it. Two theme.css names win over Kosmos's on purpose: `--font-sans` (the system font) and `--font-mono` (Geist Mono). `styles/theme-reset.css` clears Tailwind's own namespaces before Kosmos loads. The React windows read the theme file through `src/renderer/styles/tailwind.css`, which names every token for Tailwind (`border-white-a15`, `rounded-window`, `font-mono`, `duration-(--transition-duration-old-fast)`). Components never write a value themselves. To change a look, change the theme file, then this file in the same change.

## Overview

A heads-up overlay that floats over whatever the user is doing. Every window is smoky glass: the Soft preset's dark page color (`--background`, `#15171c`) at 55% for the header, Ask, Listen and Screenshot and at 85% for Settings, the Plan menu and the recovery toast, with a background blur, a 1px white edge at 40% and a soft drop shadow (see Glass below). Text is white, stepped down by opacity (95%, 90%, 80%, 70%, 60%) instead of by gray hex values. Color is rare: blue for accents, focus and selection, red for errors, green for granted permissions, and a code-highlighting palette. There is one dark look and no light mode.

## Colors

23 color tokens. Names: `white-aNN` and `black-aNN` are white and black at NN% opacity; `gray-N` is `rgb(N, N, N)`; `red-500`, `green-500` and the like are Tailwind's palette values; `system-blue` is Apple's; a Whisper hue with no such name is named by its hex (`green-28a745`); `syntax-*` is the code-highlighting palette. `transparent` and `currentColor` stay CSS keywords.

Colors were merged only where the eye cannot tell them apart: a CIEDE2000 difference under 2, measured on the color as drawn (alpha included) over black, over white and over the gray a screenshot shows under a window, since the desktop under a window is unknown. Ticket 03 records the 16 merges.

| Token                 | Value                       | Used for                                       |
| --------------------- | --------------------------- | ---------------------------------------------- |
| `--foreground-soft`   | `#e5e5e7`                   | the default text color of the content windows  |
| `--white-a15`         | `rgba(255, 255, 255, 0.15)` | white at this opacity: text, borders and fills |
| `--white-a80`         | `rgba(255, 255, 255, 0.8)`  | white at this opacity: text, borders and fills |
| `--black-a15`         | `rgba(0, 0, 0, 0.15)`       | black at this opacity: scrims and dark fills   |
| `--black`             | `#000000`                   |                                                |
| `--gray-500`          | `#6b7280`                   | neutral text, edges and fills                  |
| `--system-blue-a80`   | `rgba(0, 122, 255, 0.8)`    | accents, focus, selection and links            |
| `--system-blue`       | `#007aff`                   | links                                          |
| `--green-28a745-a30`  | `rgba(40, 167, 69, 0.3)`    | success states                                 |
| `--green-500-a85`     | `rgba(34, 197, 94, 0.85)`   | unused: no window draws it                     |
| `--red-400`           | `#f87171`                   | errors and destructive buttons                 |
| `--red-500-a10`       | `rgba(239, 68, 68, 0.1)`    | errors and destructive buttons                 |
| `--red-500-a20`       | `rgba(239, 68, 68, 0.2)`    | errors and destructive buttons                 |
| `--red-500-a30`       | `rgba(239, 68, 68, 0.3)`    | errors and destructive buttons                 |
| `--syntax-comment`    | `#6272a4`                   | code highlighting                              |
| `--syntax-cyan`       | `#8be9fd`                   | code highlighting                              |
| `--syntax-foreground` | `#f8f8f2`                   | code highlighting                              |
| `--syntax-gold`       | `#ffd700`                   | code highlighting                              |
| `--syntax-green`      | `#50fa7b`                   | code highlighting                              |
| `--syntax-orange`     | `#ffb86c`                   | code highlighting                              |
| `--syntax-pink`       | `#ff79c6`                   | code highlighting                              |
| `--syntax-purple`     | `#bd93f9`                   | code highlighting                              |
| `--syntax-yellow`     | `#f1fa8c`                   | code highlighting                              |

## Glass

The window shells draw one glass, from `packages/ui/styles/glass.css`, imported by `tailwind.css` after Kosmos. A shell opts in with `data-glass="shell"` (header, Ask, Listen, Screenshot) or `data-glass="solid"` (Settings, the Plan menu, the recovery toast: more solid, since they hold controls). The rules are unlayered, so they win over a utility on the same element. Electron's `backdrop-filter` blurs only what the page itself draws, not the desktop behind the window.

| Variable                | Value                                              | Used for                                                              |
| ----------------------- | -------------------------------------------------- | --------------------------------------------------------------------- |
| `--glass-transparency`  | `55`                                               | the one input: 0 (solid) to 100 (most see-through), from Settings     |
| `--glass-shell-opacity` | `calc(100% - var(--glass-transparency) * 9% / 11)` | 55% at the default, 100% at 0, about 18% at 100                       |
| `--glass-solid-opacity` | `calc(100% - var(--glass-transparency) * 3% / 11)` | 85% at the default, 100% at 0, about 73% at 100                       |
| `--glass-blur`          | `blur(20px) saturate(1.4)`                         | every shell, at every transparency                                    |
| `--glass-edge`          | `rgb(255 255 255 / 0.4)`                           | the 1px border of every shell (a real border, so layouts do not move) |
| `--glass-shadow`        | `0 20px 50px rgb(0 0 0 / 0.45)`                    | every shell                                                           |

The fill is `color-mix(in oklab, var(--background) <level opacity>, transparent)`, so it follows the preset's page color. The Transparency slider in Settings (0 to 100, step 5) saves the value in main, and `mountWindow` (`shared/glass-transparency.ts`) sets `--glass-transparency` on each window's `<html>` from it, at start and on every `settings:transparency-changed`; nothing else changes.

## Typography

The windows use the Mac's system font (`--font-sans`), with the longer system stack (`--font-system`) as the page font of Plan and Screenshot, and Geist Mono for code and numbers (`--font-mono`, bundled from `@fontsource-variable/geist-mono`). Text takes Kosmos's sizes (`--text-caption`, `--text-small`, `--text-body`); Whisper has no size tokens of its own. Weights (400, 500, 600) and line heights stay in the component CSS: they are not tokens.

| Token           | Value                                                                                                                 | Used for                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `--font-sans`   | `system-ui, -apple-system, sans-serif`                                                                                | every window                          |
| `--font-mono`   | `"Geist Mono Variable", ui-monospace, monospace`                                                                      | code and inline code in Ask's answers |
| `--font-system` | `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen-Sans, Ubuntu, Cantarell, 'Helvetica Neue', sans-serif` | the page font of Plan and Screenshot  |

## Layout

Spacing is Tailwind 4's spacing scale: a 4px step, and any multiple of a quarter step (1px) is allowed, so the React windows need no arbitrary pixel values and spacing has no tokens. Windows are small and dense: 8 to 16px of padding, 4 to 12px gaps. Each window is its own Electron window, sized by the main process; the header is a single row.

## Elevation & Depth

Depth comes from glass, not from layers of gray: each window shell is the glass above, with its blur, 1px edge and `--glass-shadow`. Inside a window, raised things use Kosmos's surfaces (`Card`, `--muted`) and its `--border` edge. Blurs inside a window stay in the component CSS.

## Shapes

Soft corners on panels, round pills in the header. The header bar and its buttons are full pills (Kosmos's `rounded-full`). Ask, Listen, Settings, the Plan menu, the recovery toast and Screenshot take Kosmos's `--radius-2xl`; controls take Kosmos's radii; dots and round buttons are `rounded-full`. `--radius-window` (7px) is Whisper's own.

| Token             | Value | Used for                            |
| ----------------- | ----- | ----------------------------------- |
| `--radius-window` | `7px` | the Plan and Screenshot window root |

## Motion

Quick and plain. Hover and color changes take 150ms with `ease` (`--transition-duration-old-fast`, `--ease-css`, also Tailwind's default transition until ticket 12); fades and small moves 200 to 300ms; Ask and Listen slide down in 350ms with a small overshoot (`--ease-back-out`) and up in 300ms with `--ease-sharp`. Loops (spinners, pulses, the audio wave, typing dots) have their own durations. Animation delays (the typing-dot offsets, the header's sound bars and sign-in dots) stay in the component as choreography, like spacing: they are not tokens. Playwright's screenshots stop animations. The permission setup fades between its two steps with Kosmos's `duration-fast` and has no staged entrances.

| Token                            | Value   | Used for                                |
| -------------------------------- | ------- | --------------------------------------- |
| `--transition-duration-old-fast` | `0.15s` | hover and color changes (the most used) |
| `--transition-duration-old-slow` | `0.3s`  | toasts and slides                       |
| `--transition-duration-drop`     | `0.35s` | the windows' slide down                 |
| `--animation-duration-spin`      | `1s`    | spinners (loop)                         |
| `--animation-duration-wave`      | `1.2s`  | the listen audio wave (loop)            |
| `--animation-duration-bounce`    | `1.4s`  | typing dots (loop)                      |
| `--animation-duration-breathe`   | `2s`    | the toast dot's pulse (loop)            |
| `--animation-duration-ripple`    | `2.5s`  | ripple rings (loop)                     |

| Token               | Value                                  | Used for                                 |
| ------------------- | -------------------------------------- | ---------------------------------------- |
| `--ease-css`        | `ease`                                 | the CSS keyword `ease`: most transitions |
| `--ease-css-out`    | `ease-out`                             | the CSS keyword `ease-out`: entrances    |
| `--ease-css-in-out` | `ease-in-out`                          | the CSS keyword `ease-in-out`: loops     |
| `--ease-linear`     | `linear`                               | spinners                                 |
| `--ease-power4-out` | `cubic-bezier(0.23, 1, 0.32, 1)`       | the window show and hide                 |
| `--ease-back-out`   | `cubic-bezier(0.34, 1.56, 0.64, 1)`    | the windows' slide down (overshoots)     |
| `--ease-sharp`      | `cubic-bezier(0.4, 0, 0.6, 1)`         | the windows' slide up                    |
| `--ease-power1-in`  | `cubic-bezier(0.55, 0.06, 0.68, 0.19)` | unused: no window draws it               |

## Components

The windows, all React components:

- **Header bar (React):** a shell-glass pill (`rounded-full`) holding Kosmos `Button`s: the plan as a small primary, Listen and Done as small secondaries, the rest ghost, all round; shortcuts as Kosmos `Kbd` keycaps. The Move handle and the sign-in's Reset login sit in their own round shell glass. Hover hints stay native `title`s: the 50px window cannot draw a Kosmos `Tooltip` outside itself. Whisper's own icons live in `header/header-icons.tsx`, with the Whisper logo.
- **Ask (React):** shell glass, Kosmos components on Soft's dark tokens: `button`s in the header ("New chat", copy, close), the question in `assistant-message`'s user bubble, the answer in `assistant-message` headed "Whisper" around the shared markdown component (`src/renderer/shared/markdown`, styled in `ask/ask.css` from Kosmos tokens: code blocks on `--muted` in `--font-mono`, not highlighted), the question box in `prompt-composer` (its footer holds the model chip (the open chat's model and effort once it has one), Use Screen and, once a chat is open, the Context ring: Ask's own (`ask/context-ring.tsx`), drawn like Kosmos `usage-meter`'s ring, in `--muted-foreground`, `--warning` from 80%, in a ghost icon `button` whose `tooltip` says how much of the context is used), errors in `alert`.
- **Listen (React):** shell glass, Kosmos components on Soft's dark tokens: the preset picker is a `select`, the bar's toggle and copy are `button`s; the transcript puts "me" in `--primary` bubbles on the right and "them" in `--secondary` bubbles on the left; the summary's lines are `--text-small`, its actions `item` buttons; errors in `alert`.
- **Settings (React):** a solid-glass panel (`rounded-2xl`) of Kosmos parts: `Separator`s between sections, the Credits `Meter` (the share of the month used) with a primary Buy Credits `Button`, the AI picker, the Stealth and Error reports `Switch` rows, the shortcuts as `Kbd` keycaps, the displays as `Button`s with a blue "Current" `Badge`, and small secondary `Button`s for the actions. Whisper's Stealth icon stays.
- **Plan menu (React):** a solid-glass panel (`rounded-2xl`): the Credits `Meter` (the share of the month, or of the free Credits, used; amber from 80%, red when empty) and small `Button`s for Upgrade and Buy Credits, which show a spinner and "Processing…" until the browser has the link.
- **Screenshot view (React):** a shell-glass panel (`rounded-2xl`); the image sits inside with Kosmos's `rounded-md` and `shadow-card`.
- **Permission setup (React):** a shell-glass panel (`rounded-3xl`) with the Whisper logo; each permission is a Kosmos `Card` (a faint `foreground/5` fill and an inset `ring-border` edge) with a Kosmos `StatusIcon` (not asked, requesting, granted, denied) and a secondary `Button`; the commands are one `Card` of `Kbd` rows; Back and Next/Continue are large secondary and primary buttons; the close × has a Kosmos `Tooltip`.
- **Recovery toast (React):** a solid-glass panel (`rounded-2xl`) in Kosmos's toast layout: a pulsing `bg-warning` dot, the title and subtitle, a ghost × `Button`, and small Resume (secondary, a `StatusIcon` spinner while it resumes) and Finalize (ghost) `Button`s.

## Do's and Don'ts

- Do read every color, shadow, radius, font, duration and easing from `src/renderer/styles/theme.css` with `var(--name)`, or from Kosmos's names in a Kosmos component.
- Do give a window's outer shell `data-glass="shell"` or `data-glass="solid"`, and no background, border, shadow or blur of its own.
- Do add a new variable to the theme file (in Kosmos's naming style) when a value has no token, and record it here.
- Do merge a new color into an existing token only when the CIEDE2000 difference is under 2 over black, white and the screenshot gray, and check the screenshots.
- Do build a React window from Kosmos components where one fits, added with the shadcn CLI into the shared package `packages/ui` (`packages/ui/components.json`; the registry is the local Kosmos checkout, served at `http://localhost:3000/r/{name}.json` by `pnpm dev` in `kosmos/kosmos-ui`, or by any static server on `public/r` after `pnpm registry:build`). A Kosmos component is restyled only through Kosmos's variables (the Soft preset); a look it cannot give through values is the window's own component, in the window's folder, styled from the same tokens. The recovery toast is its own component, styled like Kosmos's toast.
- Don't write a hex, `rgb()`, `rgba()`, shadow, radius, font size or duration in a component's CSS, nor in a Tailwind class (`bg-[#111]`, `rounded-[10px]`, `text-[13px]`, `duration-300`). (SVG attributes such as `stroke="white"` and colors inside a `url(data:...)` image cannot read variables, so they stay.)
- Don't add a light mode: the windows have one dark look.
- Don't change a theme value without checking the screenshots.
