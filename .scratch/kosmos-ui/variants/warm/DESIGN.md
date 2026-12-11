---
version: alpha
name: Whisper (Warm)
description: "A cream page and warm grays with near-black ink and one orange accent, in Geist. The desktop windows are dark glass over the screen."

colors:
  primary: "oklch(0.545 0.2 40)"
  on-primary: "oklch(0.985 0.003 106.5)"
  primary-dark: "oklch(0.57 0.17 41)"
  neutral: "oklch(0.975 0.004 106.5)"
  neutral-dark: "oklch(0.2 0.006 95)"
  surface: "oklch(0.99 0.002 106.5)"
  surface-dark: "oklch(0.23 0.006 95)"
  popover-dark: "oklch(0.2 0.006 95)"
  on-surface: "oklch(0.263 0.013 100.5)"
  on-surface-dark: "oklch(0.97 0.004 106.5)"
  secondary: "oklch(0.52 0.01 97)"
  secondary-dark: "oklch(0.7 0.008 97)"
  border: "oklch(0.915 0.006 97)"
  border-dark: "oklch(0.26 0.006 95)"
  ring: "oklch(0.62 0.2 38)"
  ring-dark: "oklch(0.7 0.18 42)"
  accent-text-dark: "oklch(0.7 0.18 42)"
  error: "oklch(0.55 0.225 28.5)"
  success: "oklch(0.627 0.17 149.2)"
  warning: "oklch(0.65 0.157 58.3)"

typography:
  headline-display:
    fontFamily: Geist
    fontSize: 2rem
    fontWeight: 500
    lineHeight: 40px
  headline-lg:
    fontFamily: Geist
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 28px
  headline-md:
    fontFamily: Geist
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 24px
  body-md:
    fontFamily: Geist
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: Geist
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.4
  label-lg:
    fontFamily: Geist
    fontSize: 0.875rem
    fontWeight: 500
    lineHeight: 20px
  label-md:
    fontFamily: Geist
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 16px
  label-sm:
    fontFamily: Geist
    fontSize: 0.75rem
    fontWeight: 400
    lineHeight: 16px
  mono:
    fontFamily: Geist Mono
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 20px

rounded:
  checkbox: 4px
  item: 6px
  segment: 8px
  control: 10px
  overlay: 14px
  card: 16px
  sheet: 20px
  full: 9999px

spacing:
  unit: 0.25rem
  button: 30px
  field: 34px
  row: 36px
  badge: 22px
  card-padding: 16px

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.control}"
    height: "{spacing.button}"
  text-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.control}"
    height: "{spacing.field}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.card}"
    padding: "{spacing.card-padding}"
  menu-dark:
    backgroundColor: "{colors.popover-dark}"
    textColor: "{colors.on-surface-dark}"
    rounded: "{rounded.overlay}"
  page:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.on-surface}"
  transcript-mine:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-md}"
    rounded: "{rounded.overlay}"
  error-message:
    textColor: "{colors.error}"
    typography: "{typography.body-sm}"
---

# Whisper with the Kosmos Warm preset

This is what Whisper's design file would say if the owner picks the Kosmos Warm preset. It covers the dashboard (`whisper_web/`) and the desktop windows (`src/renderer/`). After the migration, the chosen file replaces `whisper_web/DESIGN.md` and `src/renderer/DESIGN.md` as `packages/ui/DESIGN.md`. The full token list, every shadow included, is in the Kosmos UI repo at `public/r/preset-warm/DESIGN.md`.

## Overview

A cream page, near-white cards, warm grays and a warm near-black ink, with one saturated orange. It reads as friendly paper. It is the furthest of the five from today's white, neutral dashboard.

Whisper has two faces. The desktop windows float over a live call, always dark, as glass: a tint over a blurred view of the screen behind. The dashboard opens after the call to read sessions and change settings, in light mode. Both use the same Kosmos components and the same preset file, so a button looks the same in both.

Warm suits a light dashboard. A dark dashboard is possible but adds little.

## Colors

- **Primary (`oklch(0.545 0.2 40)` light, `oklch(0.57 0.17 41)` dark).** The accent. Orange. It sits between the red error color and the amber warning color, so never put it next to a warning or an error without a label. It fills the one main button per view, switches, checkboxes and your own lines in the transcript.
- **Neutral (`oklch(0.975 0.004 106.5)` light, `oklch(0.2 0.006 95)` dark).** The page. On the desktop the dark page color is the glass tint.
- **Surface (`oklch(0.99 0.002 106.5)` light, `oklch(0.23 0.006 95)` dark).** Cards and panels. Menus in dark are `oklch(0.2 0.006 95)`.
- **On-surface (`oklch(0.263 0.013 100.5)` light, `oklch(0.97 0.004 106.5)` dark).** Text.
- **Secondary (`oklch(0.52 0.01 97)` light, `oklch(0.7 0.008 97)` dark).** Quieter text: timestamps, hints, the other speaker's name.
- **Border (`oklch(0.915 0.006 97)` light, `oklch(0.26 0.006 95)` dark).** Dividers between rows only. Edges of cards and menus are shadows.
- **Ring (`oklch(0.62 0.2 38)` light, `oklch(0.7 0.18 42)` dark).** The keyboard focus outline.
- **Status.** Error `oklch(0.55 0.225 28.5)`, success `oklch(0.627 0.17 149.2)`, warning `oklch(0.65 0.157 58.3)`. Charts use the fixed Kosmos chart palette.

## Typography

Geist Sans for all text and Geist Mono for code and keyboard keys. This replaces Inter on the dashboard and the system font on the desktop.

- **Headlines.** Page titles 20px (600), section titles 16px (600). The 32px display size is only for the empty and error pages.
- **Body.** 14px on 20px lines: transcript lines, AI answers, settings rows.
- **Labels.** 14px (500) on buttons, 12px for captions, badges and timestamps.

## Layout

- Spacing steps are 4px. A button is 30px tall, a text field 34px, a list row 36px, a card has 16px padding.
- Dashboard: the Kosmos `app-sidebar` on the left, `page-header` at the top of each page, content in one column.
- Desktop: each window has a fixed size set by the main process. Content keeps 12px from the window edge, and the pill header keeps its height.

## Elevation & Depth

Warm has no style of its own. It uses the plain Kosmos rings: a 1px hairline ring in light, and a dark outer ring with a 1px rim of light in dark.

**Glass on the desktop.** Every window is dark (`.dark` on its `html`). The window shell (header, Ask, Listen, Screenshot) is glass: the dark page color at 66%, with a 24px background blur. Settings, the Plan menu and the recovery toast use the stronger level, 85%. The window edge is the preset's dark menu shadow, so the rim draws the edge in place of today's white 40% line. Everything inside a window (buttons, fields, menus, dialogs) is solid Kosmos in dark colors. `packages/ui/styles/glass.css` holds the two levels, and only the desktop loads it.

The warm gray tint turns muddy over a busy screen. Keep the tint at the stronger level (85%) on Ask and Listen if the screenshot review shows it.

## Shapes

The radius base is `0.625rem`. Every step follows from it.

| Step | Size | Use |
| --- | --- | --- |
| checkbox | 4px | Checkboxes |
| item | 6px | Rows inside menus and the sidebar |
| segment | 8px | Segments inside a segmented control |
| control | 10px | Buttons, text fields, tooltips |
| overlay | 14px | Menus, dialogs, toasts, the Ask and Listen windows |
| card | 16px | Cards and stat tiles |
| sheet | 20px | The top of a bottom sheet |
| full | pill | The desktop header, badges, radios |

This preset's own shape rules, which reach Kosmos components by their `data-slot` name:

- None. Every component keeps the default Kosmos shape.

## Components

Buttons, text fields and tabs keep the Kosmos shape under every preset.

**Dashboard.**

- Sidebar: `app-sidebar`. Search: `command-menu`.
- Activity list: `card` rows with `badge` for the session type, `empty` and `skeleton` while loading. Stats: `stat-card`.
- Session details: `panel` for the summary, transcript and questions. Your own lines take `primary`. The other speaker's lines take `muted`.
- Settings and Personalize: the `settings` block with `field`, `switch`, `select` and `textarea`. Login: `auth-forms`.

**Desktop windows.**

- Header: a pill of ghost `button`s with `kbd` for shortcuts and `tooltip` on hover. Permission setup: `card` with primary and secondary `button`s.
- Ask: `prompt-composer` for the question, `assistant-message` for the answer with Whisper's markdown inside.
- Listen: transcript lines as in the dashboard. The Whisper Preset picker is a `select`, its list rendered inside the window.
- Settings: `switch`, `radio-group` for the AI choice, `button`. Plan menu: `usage-meter`. Recovery toast: `toast`.

**Motion.** Kosmos default: 150ms for small changes, 200ms base, 250ms for menus and dialogs. Every move turns off when the system asks for reduced motion.

## Do's and Don'ts

- Do use one primary button per view. Every other button is secondary or ghost.
- Do keep the glass on the window shell only, and keep controls inside it solid.
- Do take every color from a token. A literal color fails the theme tests.
- Don't edit `packages/ui/styles/presets/*.css` by hand. Regenerate it from Kosmos.
- Don't use "preset" alone in code or docs. Say "Kosmos preset" or "Whisper Preset".
- Don't use the orange for anything that is not the one main action, or a call screen fills with orange.
