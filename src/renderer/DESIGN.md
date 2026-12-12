---
version: alpha
name: Whisper Desktop
description: "A dark, translucent overlay: smoky glass panels over the desktop, white text at a few opacities, thin white edges, small blue accents, system and Helvetica type, soft corners and quick, plain motion."

colors:
  glass-shell: "#15171c8c"
  glass-solid: "#15171cd9"
  old-background: "#0b0b0b8c"
  old-foreground: "#ffffff"
  old-muted-foreground: "#ffffff99"
  old-border: "#ffffff1a"
  old-destructive: "#ef4444"
  old-success: "#22c55ef2"
  old-warning: "#ffaa00"
  foreground-soft: "#e5e5e7"
  white-a0: "#ffffff00"
  white-a5: "#ffffff0d"
  white-a15: "#ffffff26"
  white-a20: "#ffffff33"
  white-a25: "#ffffff40"
  white-a30: "#ffffff4c"
  white-a40: "#ffffff66"
  white-a50: "#ffffff80"
  white-a70: "#ffffffb2"
  white-a80: "#ffffffcc"
  white-a90: "#ffffffe6"
  white-a95: "#fffffff2"
  black-a10: "#0000001a"
  black-a15: "#00000026"
  black-a40: "#00000066"
  black-a60: "#00000099"
  black-a80: "#000000cc"
  black-a90: "#000000e6"
  black: "#000000"
  gray-11-a66: "#0b0b0ba8"
  gray-11-a75: "#0b0b0bbf"
  gray-11-a80: "#0b0b0bcc"
  gray-11-a90: "#0b0b0be6"
  navy-00010b-a90: "#00010be6"
  navy-0a0f2c-a85: "#0a0f2cd9"
  navy-11163a-a80: "#11163acc"
  gray-102-a30: "#6666664c"
  gray-102-a40: "#66666666"
  gray-102: "#666666"
  gray-119: "#777777"
  gray-128-a20: "#80808033"
  gray-128-a30: "#8080804c"
  gray-128-a40: "#80808066"
  gray-180-a80: "#b4b4b4cc"
  gray-204: "#cccccc"
  gray-221: "#dddddd"
  gray-500: "#6b7280"
  zinc-400: "#a1a1aa"
  blue-200: "#bfdbfe"
  blue-300: "#93c5fd"
  blue-400-a20: "#60a5fa33"
  blue-400: "#60a5fa"
  blue-4a9eff-a10: "#4a9eff1a"
  blue-4a9eff-a15: "#4a9eff26"
  blue-4a9eff: "#4a9eff"
  blue-4dabf7: "#4dabf7"
  blue-500-a15: "#3b82f626"
  blue-500-a50: "#3b82f680"
  blue-500-a60: "#3b82f699"
  blue-500-a65: "#3b82f6a6"
  blue-500-a75: "#3b82f6bf"
  blue-500: "#3b82f6"
  blue-6bb6ff: "#6bb6ff"
  blue-74c0fc: "#74c0fc"
  indigo-100: "#e0e7ff"
  indigo-200: "#c7d2fe"
  system-blue-a25: "#007aff40"
  system-blue-a60: "#007aff99"
  system-blue-a80: "#007affcc"
  system-blue-a90: "#007affe6"
  system-blue: "#007aff"
  green-28a745-a30: "#28a7454c"
  green-500-a85: "#22c55ed9"
  red-400: "#f87171"
  red-500-a10: "#ef44441a"
  red-500-a20: "#ef444433"
  red-500-a30: "#ef44444c"
  system-red-a15: "#ff3b3026"
  system-red-a30: "#ff3b304c"
  system-red-a40: "#ff3b3066"
  system-red-a90: "#ff3b30e6"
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
    fontFamily: Helvetica Neue
    fontSize: 14px
    fontWeight: 400
  reading:
    fontFamily: Helvetica Neue
    fontSize: 15px
    fontWeight: 400
  label:
    fontFamily: system-ui
    fontSize: 11px
    fontWeight: 500
  heading:
    fontFamily: Helvetica Neue
    fontSize: 22px
    fontWeight: 600
  code:
    fontFamily: Geist Mono
    fontSize: 11px
    fontWeight: 400

rounded:
  2xs: 2px
  xs: 3px
  old-sm: 4px
  control: 5px
  old-md: 6px
  window: 7px
  old-lg: 8px
  panel: 10px
  old-xl: 12px
  label: 18px
  old-2xl: 20px
  old-3xl: 24px
  pill: 25px
  capsule: 9000px
  full: 9999px
  circle: 50%
  quarter: 25%
  icon: 13%

spacing:
  unit: 4px

components:
  header:
    backgroundColor: "{colors.glass-shell}"
    textColor: "{colors.old-foreground}"
    typography: "{typography.small}"
    rounded: "{rounded.capsule}"
  content-window:
    backgroundColor: "{colors.glass-shell}"
    textColor: "{colors.old-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.old-md}"
  listen-window:
    backgroundColor: "{colors.glass-shell}"
    textColor: "{colors.old-foreground}"
    typography: "{typography.reading}"
    rounded: "{rounded.old-xl}"
  settings-window:
    backgroundColor: "{colors.glass-solid}"
    textColor: "{colors.old-foreground}"
    typography: "{typography.caption}"
    rounded: "{rounded.old-lg}"
  plan-menu:
    backgroundColor: "{colors.glass-solid}"
    textColor: "{colors.old-foreground}"
    typography: "{typography.caption}"
    rounded: "{rounded.panel}"
  recovery-toast:
    backgroundColor: "{colors.glass-solid}"
    textColor: "{colors.white-a95}"
    typography: "{typography.small}"
    rounded: "{rounded.panel}"
  button-glass:
    backgroundColor: "{colors.old-background}"
    textColor: "{colors.old-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.old-lg}"
  button-glass-hover:
    backgroundColor: "{colors.gray-11-a75}"
  code-block:
    backgroundColor: "{colors.black-a40}"
    textColor: "{colors.old-foreground}"
    typography: "{typography.code}"
    rounded: "{rounded.old-sm}"
---

# Whisper Desktop

The look of the Electron windows in `src/renderer`: the header bar, Ask, Listen (transcript and summary), Settings, the Plan menu, the Screenshot view, the permission setup and the recovery toast. The values below are today's; this file records them and does not change them.

**Kosmos owns the role names; the theme file keeps today's values.** The windows load Kosmos (`packages/ui/styles/kosmos.css`, the Soft preset, dark through the `dark` class every window's `<html>` carries), so `--background`, `--foreground`, `--border`, `--radius-lg`, `--text-body`, `--transition-duration-fast` and the other Kosmos names hold Soft's dark values, which Kosmos components read. Whisper's own values live in `src/renderer/styles/theme.css`: where Kosmos uses a name, under an `old-` form (`--old-background`, `--shadow-old-card`, `--radius-old-lg`, `--text-old-body`, `--transition-duration-old-fast`, `--ease-old-power3-out`), and under Whisper's own names elsewhere. Today's controls read the `old-` tokens until tickets 09 to 11 replace them with Kosmos components; delete an `old-` token when nothing reads it. Two theme.css names win over Kosmos's on purpose: `--font-sans` (the system font) and `--font-mono` (Geist Mono). `styles/theme-reset.css` clears Tailwind's own namespaces before Kosmos loads. The React windows read the theme file through `src/renderer/styles/tailwind.css`, which names every token for Tailwind (`bg-gray-11-a66`, `rounded-panel`, `text-old-small`, `shadow-screenshot`, `duration-(--transition-duration-old-fast)`). Components never write a value themselves. To change a look, change the theme file, then this file in the same change.

## Overview

A heads-up overlay that floats over whatever the user is doing. Every window is smoky glass: the Soft preset's dark page color (`--background`, `#15171c`) at 55% for the header, Ask, Listen and Screenshot and at 85% for Settings, the Plan menu and the recovery toast, with a background blur, a 1px white edge at 40% and a soft drop shadow (see Glass below). Text is white, stepped down by opacity (95%, 90%, 80%, 70%, 60%) instead of by gray hex values. Color is rare: blue for accents, focus and selection, red for errors, green for granted permissions, and a code-highlighting palette. There is one dark look and no light mode.

## Colors

88 color tokens. Names: Kosmos's role names under their `old-` form first; `white-aNN` and `black-aNN` are white and black at NN% opacity; `gray-N` is `rgb(N, N, N)` (and `gray-11-aNN` is the dark glass); `blue-500`, `blue-400`, `red-500`, `green-500`, `zinc-400`, `indigo-100` and the like are Tailwind's palette values; `system-blue` and `system-red` are Apple's; a Whisper hue with no such name is named by its hex (`blue-4a9eff`); `syntax-*` is the code-highlighting palette. `transparent` and `currentColor` stay CSS keywords.

Colors were merged only where the eye cannot tell them apart: a CIEDE2000 difference under 2, measured on the color as drawn (alpha included) over black, over white and over the gray a screenshot shows under a window, since the desktop under a window is unknown. Ticket 03 records the 16 merges.

| Token                    | Value                       | Used for                                                    |
| ------------------------ | --------------------------- | ----------------------------------------------------------- |
| `--old-background`       | `rgba(11, 11, 11, 0.55)`    | the permission setup's glass buttons                        |
| `--old-foreground`       | `#ffffff`                   | text and icons: the main text color                         |
| `--old-muted-foreground` | `rgba(255, 255, 255, 0.6)`  | secondary text                                              |
| `--old-border`           | `rgba(255, 255, 255, 0.1)`  | dividers and the edges of controls; also hover fills        |
| `--old-destructive`      | `#ef4444`                   | error text (Ask's character limit, Settings' failed update) |
| `--old-success`          | `rgba(34, 197, 94, 0.95)`   | the granted state in the permission setup                   |
| `--old-warning`          | `#ffaa00`                   | the recovery toast's status dot                             |
| `--foreground-soft`      | `#e5e5e7`                   | the default text color of the content windows               |
| `--white-a0`             | `rgba(255, 255, 255, 0)`    | the clear end of gradients and fades                        |
| `--white-a5`             | `rgba(255, 255, 255, 0.05)` | quiet fills: hover rows, cards inside a window              |
| `--white-a15`            | `rgba(255, 255, 255, 0.15)` | white at this opacity: text, borders and fills              |
| `--white-a20`            | `rgba(255, 255, 255, 0.2)`  | white at this opacity: text, borders and fills              |
| `--white-a25`            | `rgba(255, 255, 255, 0.25)` | white at this opacity: text, borders and fills              |
| `--white-a30`            | `rgba(255, 255, 255, 0.3)`  | white at this opacity: text, borders and fills              |
| `--white-a40`            | `rgba(255, 255, 255, 0.4)`  | the 1px edge of every window                                |
| `--white-a50`            | `rgba(255, 255, 255, 0.5)`  | white at this opacity: text, borders and fills              |
| `--white-a70`            | `rgba(255, 255, 255, 0.7)`  | white at this opacity: text, borders and fills              |
| `--white-a80`            | `rgba(255, 255, 255, 0.8)`  | white at this opacity: text, borders and fills              |
| `--white-a90`            | `rgba(255, 255, 255, 0.9)`  | white at this opacity: text, borders and fills              |
| `--white-a95`            | `rgba(255, 255, 255, 0.95)` | white at this opacity: text, borders and fills              |
| `--black-a10`            | `rgba(0, 0, 0, 0.1)`        | black at this opacity: scrims and dark fills                |
| `--black-a15`            | `rgba(0, 0, 0, 0.15)`       | black at this opacity: scrims and dark fills                |
| `--black-a40`            | `rgba(0, 0, 0, 0.4)`        | black at this opacity: scrims and dark fills                |
| `--black-a60`            | `rgba(0, 0, 0, 0.6)`        | black at this opacity: scrims and dark fills                |
| `--black-a80`            | `rgba(0, 0, 0, 0.8)`        | copy buttons over code and transcripts                      |
| `--black-a90`            | `rgba(0, 0, 0, 0.9)`        | select options, code headers                                |
| `--black`                | `#000000`                   |                                                             |
| `--gray-11-a66`          | `rgba(11, 11, 11, 0.66)`    | the header buttons' circle, the setup buttons on hover      |
| `--gray-11-a75`          | `rgba(11, 11, 11, 0.75)`    | the header buttons' glass on hover                          |
| `--gray-11-a80`          | `rgba(11, 11, 11, 0.8)`     | Listen's preset select                                      |
| `--gray-11-a90`          | `rgba(11, 11, 11, 0.9)`     | Listen's preset select on hover                             |
| `--navy-00010b-a90`      | `rgba(0, 1, 11, 0.9)`       | the permission setup's background gradient                  |
| `--navy-0a0f2c-a85`      | `rgba(10, 15, 44, 0.85)`    | the permission setup's background gradient                  |
| `--navy-11163a-a80`      | `rgba(17, 22, 58, 0.8)`     | the permission setup's background gradient                  |
| `--gray-102-a30`         | `rgba(102, 102, 102, 0.3)`  | neutral text, edges and fills                               |
| `--gray-102-a40`         | `rgba(102, 102, 102, 0.4)`  | neutral text, edges and fills                               |
| `--gray-102`             | `#666666`                   | neutral text, edges and fills                               |
| `--gray-119`             | `#777777`                   | neutral text, edges and fills                               |
| `--gray-128-a20`         | `rgba(128, 128, 128, 0.2)`  | neutral text, edges and fills                               |
| `--gray-128-a30`         | `rgba(128, 128, 128, 0.3)`  | neutral text, edges and fills                               |
| `--gray-128-a40`         | `rgba(128, 128, 128, 0.4)`  | neutral text, edges and fills                               |
| `--gray-180-a80`         | `rgba(180, 180, 180, 0.8)`  | neutral text, edges and fills                               |
| `--gray-204`             | `#cccccc`                   | neutral text, edges and fills                               |
| `--gray-221`             | `#dddddd`                   | neutral text, edges and fills                               |
| `--gray-500`             | `#6b7280`                   | neutral text, edges and fills                               |
| `--zinc-400`             | `#a1a1aa`                   | muted text in Ask and the summary                           |
| `--blue-200`             | `#bfdbfe`                   | accents, focus, selection and links                         |
| `--blue-300`             | `#93c5fd`                   | accents, focus, selection and links                         |
| `--blue-400-a20`         | `rgba(96, 165, 250, 0.2)`   | accents, focus, selection and links                         |
| `--blue-400`             | `#60a5fa`                   | accents, focus, selection and links                         |
| `--blue-4a9eff-a10`      | `rgba(74, 158, 255, 0.1)`   | accents, focus, selection and links                         |
| `--blue-4a9eff-a15`      | `rgba(74, 158, 255, 0.15)`  | accents, focus, selection and links                         |
| `--blue-4a9eff`          | `#4a9eff`                   | accents, focus, selection and links                         |
| `--blue-4dabf7`          | `#4dabf7`                   | accents, focus, selection and links                         |
| `--blue-500-a15`         | `rgba(59, 130, 246, 0.15)`  | accents, focus, selection and links                         |
| `--blue-500-a50`         | `rgba(59, 130, 246, 0.5)`   | accents, focus, selection and links                         |
| `--blue-500-a60`         | `rgba(59, 130, 246, 0.6)`   | accents, focus, selection and links                         |
| `--blue-500-a65`         | `rgba(59, 130, 246, 0.65)`  | accents, focus, selection and links                         |
| `--blue-500-a75`         | `rgba(59, 130, 246, 0.75)`  | accents, focus, selection and links                         |
| `--blue-500`             | `#3b82f6`                   | accents, focus, selection and links                         |
| `--blue-6bb6ff`          | `#6bb6ff`                   | accents, focus, selection and links                         |
| `--blue-74c0fc`          | `#74c0fc`                   | accents, focus, selection and links                         |
| `--indigo-100`           | `#e0e7ff`                   | accents, focus, selection and links                         |
| `--indigo-200`           | `#c7d2fe`                   | accents, focus, selection and links                         |
| `--system-blue-a25`      | `rgba(0, 122, 255, 0.25)`   | accents, focus, selection and links                         |
| `--system-blue-a60`      | `rgba(0, 122, 255, 0.6)`    | accents, focus, selection and links                         |
| `--system-blue-a80`      | `rgba(0, 122, 255, 0.8)`    | accents, focus, selection and links                         |
| `--system-blue-a90`      | `rgba(0, 122, 255, 0.9)`    | accents, focus, selection and links                         |
| `--system-blue`          | `#007aff`                   | links and the selected state in Settings                    |
| `--green-28a745-a30`     | `rgba(40, 167, 69, 0.3)`    | success states                                              |
| `--green-500-a85`        | `rgba(34, 197, 94, 0.85)`   | unused: no window draws it                                  |
| `--red-400`              | `#f87171`                   | errors and destructive buttons                              |
| `--red-500-a10`          | `rgba(239, 68, 68, 0.1)`    | errors and destructive buttons                              |
| `--red-500-a20`          | `rgba(239, 68, 68, 0.2)`    | errors and destructive buttons                              |
| `--red-500-a30`          | `rgba(239, 68, 68, 0.3)`    | errors and destructive buttons                              |
| `--system-red-a15`       | `rgba(255, 59, 48, 0.15)`   | Settings' destructive buttons                               |
| `--system-red-a30`       | `rgba(255, 59, 48, 0.3)`    | Settings' destructive buttons                               |
| `--system-red-a40`       | `rgba(255, 59, 48, 0.4)`    | Settings' destructive buttons                               |
| `--system-red-a90`       | `rgba(255, 59, 48, 0.9)`    | Settings' destructive buttons                               |
| `--syntax-comment`       | `#6272a4`                   | code highlighting                                           |
| `--syntax-cyan`          | `#8be9fd`                   | code highlighting                                           |
| `--syntax-foreground`    | `#f8f8f2`                   | code highlighting                                           |
| `--syntax-gold`          | `#ffd700`                   | code highlighting                                           |
| `--syntax-green`         | `#50fa7b`                   | code highlighting                                           |
| `--syntax-orange`        | `#ffb86c`                   | code highlighting                                           |
| `--syntax-pink`          | `#ff79c6`                   | code highlighting                                           |
| `--syntax-purple`        | `#bd93f9`                   | code highlighting                                           |
| `--syntax-yellow`        | `#f1fa8c`                   | code highlighting                                           |

## Glass

The window shells draw one glass, from `packages/ui/styles/glass.css`, imported by `tailwind.css` after Kosmos. A shell opts in with `data-glass="shell"` (header, Ask, Listen, Screenshot) or `data-glass="solid"` (Settings, the Plan menu, the recovery toast: more solid, since they hold controls). The rules are unlayered, so they win over a utility on the same element. Electron's `backdrop-filter` blurs only what the page itself draws, not the desktop behind the window.

| Variable                | Value                                              | Used for                                                              |
| ----------------------- | -------------------------------------------------- | --------------------------------------------------------------------- |
| `--glass-transparency`  | `55`                                               | the one input: 0 (solid) to 100 (most see-through); ticket 13 sets it |
| `--glass-shell-opacity` | `calc(100% - var(--glass-transparency) * 9% / 11)` | 55% at the default, 100% at 0, about 18% at 100                       |
| `--glass-solid-opacity` | `calc(100% - var(--glass-transparency) * 3% / 11)` | 85% at the default, 100% at 0, about 73% at 100                       |
| `--glass-blur`          | `blur(20px) saturate(1.4)`                         | every shell, at every transparency                                    |
| `--glass-edge`          | `rgb(255 255 255 / 0.4)`                           | the 1px border of every shell (a real border, so layouts do not move) |
| `--glass-shadow`        | `0 20px 50px rgb(0 0 0 / 0.45)`                    | every shell                                                           |

The fill is `color-mix(in oklab, var(--background) <level opacity>, transparent)`, so it follows the preset's page color. To change the transparency, set `--glass-transparency` on `<html>`; nothing else changes.

## Typography

The windows use the Mac's system font in the header, toast and Settings (`--font-sans`), Helvetica Neue in Ask, Listen and the summary (`--font-helvetica`, `--font-helvetica-system`), the longer system stack in Ask and Screenshot (`--font-system`), Inter on the content page body (`--font-inter`), and Geist Mono for code and numbers (`--font-mono`, bundled from `@fontsource-variable/geist-mono`). Sizes run from 9px to 48px; most text is 12px (`--text-old-caption`), with 13px header text, 14px body and 15px reading text for answers and summaries. Weights (400, 500, 600) and line heights stay in the component CSS: they are not tokens.

| Token                     | Value                                                                                                                 | Used for                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `--font-sans`             | `system-ui, -apple-system, sans-serif`                                                                                | the header, toast and Settings                                   |
| `--font-mono`             | `"Geist Mono Variable", ui-monospace, monospace`                                                                      | code in Ask, Listen and the summary, inline code, Listen's timer |
| `--font-helvetica`        | `'Helvetica Neue', sans-serif`                                                                                        | Ask, Listen and summary text                                     |
| `--font-helvetica-system` | `'Helvetica Neue', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`                                 | the permission setup, Listen and Plan                            |
| `--font-system`           | `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen-Sans, Ubuntu, Cantarell, 'Helvetica Neue', sans-serif` | Ask and Screenshot                                               |
| `--font-inter`            | `'Inter', -apple-system, BlinkMacSystemFont, sans-serif`                                                              | the content page body                                            |

| Token                | Value   | Used for                                     |
| -------------------- | ------- | -------------------------------------------- |
| `--text-micro`       | `9px`   | Settings' tiny counters                      |
| `--text-tiny`        | `10px`  | small badges                                 |
| `--text-label`       | `11px`  | labels and shortcut keys                     |
| `--text-old-caption` | `12px`  | captions, buttons, most small text           |
| `--text-old-small`   | `13px`  | header text, toast titles                    |
| `--text-old-body`    | `14px`  | body text                                    |
| `--text-reading`     | `15px`  | answer and summary text                      |
| `--text-old-title`   | `16px`  | titles                                       |
| `--text-subheading`  | `17px`  | summary section titles                       |
| `--text-old-lead`    | `18px`  | close glyphs, the setup subtitle             |
| `--text-old-heading` | `22px`  | permission setup headings                    |
| `--text-old-display` | `40px`  | the setup logo letter                        |
| `--text-old-hero`    | `48px`  | the setup title                              |
| `--text-code`        | `0.8em` | Ask's citation links, relative to their text |

## Layout

Spacing is Tailwind 4's spacing scale: a 4px step, and any multiple of a quarter step (1px) is allowed, so the React windows need no arbitrary pixel values and spacing has no tokens. Windows are small and dense: 8 to 16px of padding, 4 to 12px gaps. Each window is its own Electron window, sized by the main process; the header is a single row.

## Elevation & Depth

Depth comes from glass, not from layers of gray: each window shell is the glass above, with its blur, 1px edge and `--glass-shadow`. Inside a window, raised things use a lighter white fill (`--white-a5` to `--white-a15`) and an `--old-border` edge. Blurs inside a window stay in the component CSS.

| Token                  | Value                                | Used for                                           |
| ---------------------- | ------------------------------------ | -------------------------------------------------- |
| `--shadow-old-control` | `0 1px 2px rgba(0, 0, 0, 0.1)`       | the knob of Settings' toggle switch                |
| `--shadow-old-card`    | `0 8px 32px rgba(0, 0, 0, 0.3)`      | the permission setup                               |
| `--shadow-screenshot`  | `0 4px 16px rgba(0, 0, 0, 0.4)`      | the captured image in the Screenshot window        |
| `--shadow-old-lift`    | `0 8px 25px rgba(0, 0, 0, 0.3)`      | the permission setup's navigation buttons on hover |
| `--shadow-focus`       | `0 0 0 1px rgba(0, 122, 255, 0.3)`   | the selected monitor in Settings                   |
| `--shadow-outline`     | `0 0 0 2px rgba(255, 255, 255, 0.1)` | Listen's preset select on focus                    |
| `--shadow-glow`        | `0 0 20px rgba(74, 158, 255, 0.3)`   | Ask's "use screen" button when on                  |
| `--shadow-glow-strong` | `0 0 25px rgba(74, 158, 255, 0.4)`   | the same button on hover                           |
| `--shadow-text-glow`   | `0 0 20px rgba(59, 130, 246, 0.15)`  | the permission setup's title glow (text-shadow)    |

## Shapes

Soft corners on panels, round pills in the header. The header bar and its buttons are full pills (`--radius-capsule`, 9000px; `--radius-full`, 9999px, is the same look for the Settings switch). Content windows use 6 to 12px (`--radius-old-md`, `--radius-old-lg`, `--radius-old-xl`); buttons and small controls 3 to 8px; dots and round buttons are circles (`--radius-circle`). Values are kept as they were, so near neighbours (5px, 7px, 10px) have their own tokens.

| Token              | Value    | Used for                                             |
| ------------------ | -------- | ---------------------------------------------------- |
| `--radius-2xs`     | `2px`    | Settings' preset toggle                              |
| `--radius-xs`      | `3px`    | scrollbar thumbs, small chips                        |
| `--radius-old-sm`  | `4px`    | small buttons, code blocks                           |
| `--radius-control` | `5px`    | Listen's toggle and select                           |
| `--radius-old-md`  | `6px`    | the Ask window, small cards                          |
| `--radius-window`  | `7px`    | the content window root, toast buttons               |
| `--radius-old-lg`  | `8px`    | Settings and Screenshot windows, buttons             |
| `--radius-panel`   | `10px`   | the recovery toast and the Plan menu                 |
| `--radius-old-xl`  | `12px`   | Listen and other large panels                        |
| `--radius-label`   | `18px`   | the header's label                                   |
| `--radius-old-2xl` | `20px`   | Ask's close button                                   |
| `--radius-old-3xl` | `24px`   | Ask's "use screen" button                            |
| `--radius-pill`    | `25px`   | header buttons                                       |
| `--radius-capsule` | `9000px` | the header bar and its buttons (9000px: a full pill) |
| `--radius-full`    | `9999px` | Settings' toggle switch                              |
| `--radius-circle`  | `50%`    | dots, avatars, round icon buttons                    |
| `--radius-quarter` | `25%`    | a header icon                                        |
| `--radius-icon`    | `13%`    | Ask's icon boxes                                     |

## Motion

Quick and plain. Hover and color changes take 150ms with `ease` (`--transition-duration-old-fast`, `--ease-css`, also Tailwind's default transition until ticket 12); fades and small moves 200 to 300ms; Ask and Listen slide down in 350ms with a small overshoot (`--ease-back-out`) and up in 300ms with `--ease-sharp`. Loops (spinners, pulses, the audio wave, typing dots) have their own durations. Animation delays (the staggered entrances of the permission setup, the typing-dot offsets) stay in the component CSS as choreography, like spacing: they are not tokens. Playwright's screenshots stop animations. The permission setup's step, title, subtitle and rows rise in by `top`, not `transform`: a transform animation leaves the blurred buttons inside them on a layer whose sub-pixel raster offset is picked mid-animation, so their text landed 0.2px differently on each launch. The rows' animation keeps nothing once it ends (`backwards`), so no layer is left on them; each row is the backdrop root the blur reads (the area a `backdrop-filter` may sample) through a no-op `filter: opacity(1)`, as the rows' kept opacity used to make it, which keeps the buttons' fill.

| Token                               | Value   | Used for                                                    |
| ----------------------------------- | ------- | ----------------------------------------------------------- |
| `--transition-duration-press`       | `0.08s` | press feedback                                              |
| `--transition-duration-old-instant` | `0.1s`  | tiny state changes                                          |
| `--transition-duration-old-fast`    | `0.15s` | hover and color changes (the most used)                     |
| `--transition-duration-old-base`    | `0.2s`  | fades, small moves                                          |
| `--transition-duration-old-overlay` | `0.25s` | the content window's show and hide                          |
| `--transition-duration-old-slow`    | `0.3s`  | toasts and slides                                           |
| `--transition-duration-drop`        | `0.35s` | the windows' slide down                                     |
| `--transition-duration-enter`       | `0.4s`  | entrances in the permission setup and Ask                   |
| `--transition-duration-old-reveal`  | `0.5s`  | staged fade-ins of the setup                                |
| `--transition-duration-ripple`      | `0.6s`  | the toast's ripple                                          |
| `--animation-duration-spin`         | `1s`    | spinners (loop)                                             |
| `--animation-duration-wave`         | `1.2s`  | the listen audio wave (loop)                                |
| `--animation-duration-bounce`       | `1.4s`  | typing dots (loop)                                          |
| `--animation-duration-pulse`        | `1.5s`  | thinking pulses (loop)                                      |
| `--animation-duration-breathe`      | `2s`    | the toast dot's pulse (loop)                                |
| `--animation-duration-ripple`       | `2.5s`  | ripple rings (loop)                                         |
| `--animation-duration-shine`        | `3s`    | slow loops: the shiny text, a ripple ring, the slow spinner |

| Token                   | Value                                    | Used for                                      |
| ----------------------- | ---------------------------------------- | --------------------------------------------- |
| `--ease-css`            | `ease`                                   | the CSS keyword `ease`: most transitions      |
| `--ease-css-out`        | `ease-out`                               | the CSS keyword `ease-out`: entrances         |
| `--ease-css-in-out`     | `ease-in-out`                            | the CSS keyword `ease-in-out`: loops          |
| `--ease-linear`         | `linear`                                 | spinners                                      |
| `--ease-old-power3-out` | `cubic-bezier(0.25, 1, 0.5, 1)`          | Ask's message slide-in (same value as Kosmos) |
| `--ease-power4-out`     | `cubic-bezier(0.23, 1, 0.32, 1)`         | the window show and hide                      |
| `--ease-back-out`       | `cubic-bezier(0.34, 1.56, 0.64, 1)`      | the windows' slide down (overshoots)          |
| `--ease-back-in-out`    | `cubic-bezier(0.68, -0.55, 0.265, 1.55)` | the setup logo spring                         |
| `--ease-sharp`          | `cubic-bezier(0.4, 0, 0.6, 1)`           | the windows' slide up                         |
| `--ease-power1-out`     | `cubic-bezier(0.25, 0.46, 0.45, 0.94)`   | the setup step slide-in                       |
| `--ease-power1-in`      | `cubic-bezier(0.55, 0.06, 0.68, 0.19)`   | unused: no window draws it                    |

## Components

The windows, all React components:

- **Header bar (React):** shell glass, `--radius-capsule`; buttons inside are transparent pills that fill with `--white-a15` or `--white-a20` on hover. Text `--text-old-small` in `--font-sans`.
- **Ask (React):** shell glass, `--radius-old-md`; the user's question sits in a `--white-a5` bubble with a `--white-a15` edge; answers in `--text-old-body` through the shared markdown component (`src/renderer/shared/markdown`); code blocks on `--black-a40` in plain `--old-foreground`, in `--font-mono`, not highlighted.
- **Listen (React):** shell glass, `--radius-old-xl`; the transcript and summary use `--font-helvetica`; the preset select is `--gray-11-a80`.
- **Settings (React):** solid glass, `--radius-old-lg`; destructive buttons use the `system-red-*` tints; selection uses `system-blue-*` and `blue-500-*`.
- **Plan menu (React):** solid glass, `--radius-panel`.
- **Screenshot view (React):** shell glass, `--radius-old-lg`, the image lifted by `--shadow-screenshot`.
- **Permission setup (React):** a navy gradient (`navy-*`), glass buttons (`--old-background`, hover `--gray-11-a66`/`--gray-11-a75`), `--old-success` for granted steps, staged entrances.
- **Recovery toast (React):** solid glass, `--radius-panel`, an `--old-warning` dot.

## Do's and Don'ts

- Do read every color, shadow, radius, font, duration and easing from `src/renderer/styles/theme.css` with `var(--name)`, or from Kosmos's names in a Kosmos component.
- Do give a window's outer shell `data-glass="shell"` or `data-glass="solid"`, and no background, border, shadow or blur of its own.
- Do add a new variable to the theme file (in Kosmos's naming style) when a value has no token, and record it here.
- Do merge a new color into an existing token only when the CIEDE2000 difference is under 2 over black, white and the screenshot gray, and check the screenshots.
- Do build a React window from Kosmos components where one fits, added with the shadcn CLI into the shared package `packages/ui` (`packages/ui/components.json`; the registry is the local Kosmos checkout, served at `http://localhost:3000/r/{name}.json` by `pnpm dev` in `kosmos/kosmos-ui`, or by any static server on `public/r` after `pnpm registry:build`). A Kosmos component is restyled only through Kosmos's variables (the Soft preset); a look it cannot give through values is the window's own component, in the window's folder, styled from the same tokens. The recovery toast is its own component.
- Don't write a hex, `rgb()`, `rgba()`, shadow, radius, font size or duration in a component's CSS, nor in a Tailwind class (`bg-[#111]`, `rounded-[10px]`, `text-[13px]`, `duration-300`). (SVG attributes such as `stroke="white"` and colors inside a `url(data:...)` image cannot read variables, so they stay.)
- Don't add a light mode: the windows have one dark look.
- Don't change a theme value without checking the screenshots.
