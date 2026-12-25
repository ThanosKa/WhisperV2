---
version: alpha
name: Whisper (Soft)
description: "A cool gray page and white cards on deep, soft shadows, very round corners and a blue accent, in Geist. The desktop windows are dark glass over the screen."

colors:
  primary: "oklch(0.537 0.232 261.9)"
  on-primary: "#ffffff"
  primary-dark: "oklch(0.55 0.2 262)"
  neutral: "#f5f6f8"
  neutral-dark: "#15171c"
  surface: "#ffffff"
  surface-dark: "#1d2027"
  popover-dark: "#22262e"
  on-surface: "#1c1f24"
  on-surface-dark: "#eceef2"
  secondary: "#5f6670"
  secondary-dark: "#a0a7b3"
  border: "#e8eaee"
  border-dark: "#2a2e37"
  ring: "#1f6bff"
  ring-dark: "#6ea1ff"
  accent-text-dark: "#6ea1ff"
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
    fontWeight: 550
    lineHeight: 28px
  headline-md:
    fontFamily: Geist
    fontSize: 1rem
    fontWeight: 550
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
  checkbox: 10px
  item: 12px
  segment: 14px
  control: 16px
  overlay: 20px
  card: 22px
  sheet: 26px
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

# Whisper with the Kosmos Soft preset

This is what Whisper's design file would say if the owner picks the Kosmos Soft preset. It covers the dashboard (`whisper_web/`) and the desktop windows (`src/renderer/`). After the migration, the chosen file replaces `whisper_web/DESIGN.md` and `src/renderer/DESIGN.md` as `packages/ui/DESIGN.md`. The full token list, every shadow included, is in the Kosmos UI repo at `public/r/preset-soft/DESIGN.md`.

## Overview

A cool gray page and white cards that float on deep, soft shadows under a 16px radius, with pills for tags, segments and the sidebar. Each surface reads as a soft cushion. The blue accent is close to today's Whisper blue.

Whisper has two faces. The desktop windows float over a live call, always dark, as glass: a tint over a blurred view of the screen behind. The dashboard opens after the call to read sessions and change settings, in light mode. Both use the same Kosmos components and the same preset file, so a button looks the same in both.

Soft's light mode is its strongest side and suits the dashboard as it is.

## Colors

- **Primary (`oklch(0.537 0.232 261.9)` light, `oklch(0.55 0.2 262)` dark).** The accent. Blue. It stays clear of every status color. It fills the one main button per view, switches, checkboxes and your own lines in the transcript.
- **Neutral (`#f5f6f8` light, `#15171c` dark).** The page. On the desktop the dark page color is the glass tint.
- **Surface (`#ffffff` light, `#1d2027` dark).** Cards and panels. Menus in dark are `#22262e`.
- **On-surface (`#1c1f24` light, `#eceef2` dark).** Text.
- **Secondary (`#5f6670` light, `#a0a7b3` dark).** Quieter text: timestamps, hints, the other speaker's name.
- **Border (`#e8eaee` light, `#2a2e37` dark).** Dividers between rows only. Edges of cards and menus are shadows.
- **Ring (`#1f6bff` light, `#6ea1ff` dark).** The keyboard focus outline.
- **Status.** Error `oklch(0.55 0.225 28.5)`, success `oklch(0.627 0.17 149.2)`, warning `oklch(0.65 0.157 58.3)`. Charts use the fixed Kosmos chart palette.

## Typography

Geist Sans for all text and Geist Mono for code and keyboard keys. This replaces Inter on the dashboard and the system font on the desktop.

- **Headlines.** Page titles 20px (550), section titles 16px (550). The 32px display size is only for the empty and error pages.
- **Body.** 14px on 20px lines: transcript lines, AI answers, settings rows.
- **Labels.** 14px (500) on buttons, 12px for captions, badges and timestamps.

## Layout

- Spacing steps are 4px. A button is 30px tall, a text field 34px, a list row 36px, a card has 16px padding.
- Dashboard: the Kosmos `app-sidebar` on the left, `page-header` at the top of each page, content in one column.
- Desktop: each window has a fixed size set by the main process. Content keeps 12px from the window edge, and the pill header keeps its height.

## Elevation & Depth

Soft swaps hairlines for deep, diffuse, cool shadows. Dialogs get a larger radius. Titles are lighter (550).

**Glass on the desktop.** Every window is dark (`.dark` on its `html`). The window shell (header, Ask, Listen, Screenshot) is glass: the dark page color at 66%, with a 24px background blur. Settings, the Plan menu and the recovery toast use the stronger level, 85%. The window edge is the preset's dark menu shadow, so the rim draws the edge in place of today's white 40% line. Everything inside a window (buttons, fields, menus, dialogs) is solid Kosmos in dark colors. `packages/ui/styles/glass.css` holds the two levels, and only the desktop loads it.

Soft's dark gray is almost neutral, so under glass the windows look much like today. The 16px controls can look puffy in the small header. Check it in the screenshot review.

## Shapes

The radius base is `1rem`. Every step follows from it.

| Step | Size | Use |
| --- | --- | --- |
| checkbox | 10px | Checkboxes |
| item | 12px | Rows inside menus and the sidebar |
| segment | 14px | Segments inside a segmented control |
| control | 16px | Buttons, text fields, tooltips |
| overlay | 20px | Menus, dialogs, toasts, the Ask and Listen windows |
| card | 22px | Cards and stat tiles |
| sheet | 26px | The top of a bottom sheet |
| full | pill | The desktop header, badges, radios |

This preset's own shape rules, which reach Kosmos components by their `data-slot` name:

- Badges, keyboard keys, segmented controls and sidebar items are pills.
- The current sidebar item is a raised white pill.
- Dialogs take a larger radius than menus.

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

**Motion.** Slower and softer: 180ms for small changes, 260ms base, 320ms for menus and dialogs. Every move turns off when the system asks for reduced motion.

## Do's and Don'ts

- Do use one primary button per view. Every other button is secondary or ghost.
- Do keep the glass on the window shell only, and keep controls inside it solid.
- Do take every color from a token. A literal color fails the theme tests.
- Don't edit `packages/ui/styles/presets/*.css` by hand. Regenerate it from Kosmos.
- Don't use "preset" alone in code or docs. Say "Kosmos preset" or "Whisper Preset".
- Don't add borders to cards. Soft draws depth with shadow only.
