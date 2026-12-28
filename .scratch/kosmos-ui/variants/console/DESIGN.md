---
version: alpha
name: Whisper (Console)
description: "Near-black in dark and cool white in light, tight corners, hairline rings, uppercase mono labels and a violet accent, in Geist. The desktop windows are dark glass over the screen."

colors:
  primary: "oklch(0.52 0.22 287)"
  on-primary: "#ffffff"
  primary-dark: "oklch(0.55 0.21 288)"
  neutral: "#f4f4f6"
  neutral-dark: "#0c0c0f"
  surface: "#ffffff"
  surface-dark: "#141417"
  popover-dark: "#18181c"
  on-surface: "#18181d"
  on-surface-dark: "#ededf2"
  secondary: "#62626d"
  secondary-dark: "#8b8b96"
  border: "#e5e5ea"
  border-dark: "#222228"
  ring: "oklch(0.55 0.22 287)"
  ring-dark: "#8b68ff"
  accent-text-dark: "#9b7dff"
  error: "oklch(0.545 0.21 27)"
  success: "oklch(0.6 0.15 155)"
  warning: "oklch(0.66 0.16 55)"

typography:
  headline-display:
    fontFamily: Geist
    fontSize: 2rem
    fontWeight: 600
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
  checkbox: 0px
  item: 2px
  segment: 4px
  control: 6px
  overlay: 10px
  card: 12px
  sheet: 12px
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

# Whisper with the Kosmos Console preset

This is what Whisper's design file would say if the owner picks the Kosmos Console preset. It covers the dashboard (`whisper_web/`) and the desktop windows (`src/renderer/`). After the migration, the chosen file replaces `whisper_web/DESIGN.md` and `src/renderer/DESIGN.md` as `packages/ui/DESIGN.md`. The full token list, every shadow included, is in the Kosmos UI repo at `public/r/preset-console/DESIGN.md`.

## Overview

Violet-tinted grays on a near-black desk in dark and a cool white one in light, under a tight 6px radius. It is made for dense tools that live in dark mode. Its shape is precise: hairline rings, square tags and uppercase mono labels.

Whisper has two faces. The desktop windows float over a live call, always dark, as glass: a tint over a blurred view of the screen behind. The dashboard opens after the call to read sessions and change settings, in light mode. Both use the same Kosmos components and the same preset file, so a button looks the same in both.

Console is made for dark mode. If the dashboard stays light, it looks clean but plain.

## Colors

- **Primary (`oklch(0.52 0.22 287)` light, `oklch(0.55 0.21 288)` dark).** The accent. Violet. It stays clear of every status color. It fills the one main button per view, switches, checkboxes and your own lines in the transcript.
- **Neutral (`#f4f4f6` light, `#0c0c0f` dark).** The page. On the desktop the dark page color is the glass tint.
- **Surface (`#ffffff` light, `#141417` dark).** Cards and panels. Menus in dark are `#18181c`.
- **On-surface (`#18181d` light, `#ededf2` dark).** Text.
- **Secondary (`#62626d` light, `#8b8b96` dark).** Quieter text: timestamps, hints, the other speaker's name.
- **Border (`#e5e5ea` light, `#222228` dark).** Dividers between rows only. Edges of cards and menus are shadows.
- **Ring (`oklch(0.55 0.22 287)` light, `#8b68ff` dark).** The keyboard focus outline.
- **Status.** Error `oklch(0.545 0.21 27)`, success `oklch(0.6 0.15 155)`, warning `oklch(0.66 0.16 55)`. Charts use the fixed Kosmos chart palette.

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

Hairline rings in light. In dark, a black outer ring plus an inner rim. From 48rem wide, the dashboard's main area is a framed panel.

**Glass on the desktop.** Every window is dark (`.dark` on its `html`). The window shell (header, Ask, Listen, Screenshot) is glass: the dark page color at 66%, with a 24px background blur. Settings, the Plan menu and the recovery toast use the stronger level, 85%. The window edge is the preset's dark menu shadow, so the rim draws the edge in place of today's white 40% line. Everything inside a window (buttons, fields, menus, dialogs) is solid Kosmos in dark colors. `packages/ui/styles/glass.css` holds the two levels, and only the desktop loads it.

The violet reads well on dark glass, and the tight corners keep small windows crisp. The uppercase mono labels feel technical for people in a sales or school call. Keep them out of Listen's transcript.

## Shapes

The radius base is `0.375rem`. Every step follows from it.

| Step | Size | Use |
| --- | --- | --- |
| checkbox | 0px | Checkboxes |
| item | 2px | Rows inside menus and the sidebar |
| segment | 4px | Segments inside a segmented control |
| control | 6px | Buttons, text fields, tooltips |
| overlay | 10px | Menus, dialogs, toasts, the Ask and Listen windows |
| card | 12px | Cards and stat tiles |
| sheet | 12px | The top of a bottom sheet |
| full | pill | The desktop header, badges, radios |

This preset's own shape rules, which reach Kosmos components by their `data-slot` name:

- Table heads, sidebar group labels and menu labels are uppercase Geist Mono.
- Badges are 4px squares in mono. The checkbox is 3px.
- Numbers line up (tabular figures) everywhere.
- The current sidebar item is a raised row.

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

**Motion.** Snappy: 90ms for small changes, 120ms base. Every move turns off when the system asks for reduced motion.

## Do's and Don'ts

- Do use one primary button per view. Every other button is secondary or ghost.
- Do keep the glass on the window shell only, and keep controls inside it solid.
- Do take every color from a token. A literal color fails the theme tests.
- Don't edit `packages/ui/styles/presets/*.css` by hand. Regenerate it from Kosmos.
- Don't use "preset" alone in code or docs. Say "Kosmos preset" or "Whisper Preset".
- Don't use mono for running text, only for labels, numbers and code.
