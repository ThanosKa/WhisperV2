---
version: alpha
name: Whisper (Night)
description: "A near-black instrument panel with each surface lit by a 1px rim, glowing focus and a mint accent, in Geist. The desktop windows are dark glass over the screen."

colors:
  primary: "oklch(0.49 0.11 172)"
  on-primary: "#ffffff"
  primary-dark: "oklch(0.51 0.11 170)"
  neutral: "#f2f3f5"
  neutral-dark: "#0d0e10"
  surface: "#ffffff"
  surface-dark: "#15171a"
  popover-dark: "#191b1f"
  on-surface: "#121418"
  on-surface-dark: "#f3f5f9"
  secondary: "#5c616b"
  secondary-dark: "#959aa3"
  border: "#e4e6ea"
  border-dark: "#22252a"
  ring: "oklch(0.52 0.11 172)"
  ring-dark: "oklch(0.8 0.15 168)"
  accent-text-dark: "oklch(0.8 0.15 168)"
  error: "oklch(0.545 0.225 28.5)"
  success: "oklch(0.627 0.17 149.2)"
  warning: "oklch(0.65 0.157 58.3)"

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
  checkbox: 2px
  item: 4px
  segment: 6px
  control: 8px
  overlay: 12px
  card: 14px
  sheet: 16px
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

# Whisper with the Kosmos Night preset

This is what Whisper's design file would say if the owner picks the Kosmos Night preset. It covers the dashboard (`whisper_web/`) and the desktop windows (`src/renderer/`). After the migration, the chosen file replaces `whisper_web/DESIGN.md` and `src/renderer/DESIGN.md` as `packages/ui/DESIGN.md`. The full token list, every shadow included, is in the Kosmos UI repo at `public/r/preset-night/DESIGN.md`.

## Overview

Made for dark mode, an instrument panel: a near-black page, cards and menus each one step lighter and lit by a 1px rim, a darker sidebar, an 8px radius and a mint accent. Focus glows, and the current page is a raised key. Its light version is a cool daylight gray.

Whisper has two faces. The desktop windows float over a live call, always dark, as glass: a tint over a blurred view of the screen behind. The dashboard opens after the call to read sessions and change settings, in light mode. Both use the same Kosmos components and the same preset file, so a button looks the same in both.

Night looks its best in dark. If the owner picks Night, the dashboard should follow the system's dark mode (a question in ticket 01).

## Colors

- **Primary (`oklch(0.49 0.11 172)` light, `oklch(0.51 0.11 170)` dark).** The accent. Mint. Its hue is close to the green success color, so a recording dot and a saved check can look alike. Give every status a label or an icon. It fills the one main button per view, switches, checkboxes and your own lines in the transcript.
- **Neutral (`#f2f3f5` light, `#0d0e10` dark).** The page. On the desktop the dark page color is the glass tint.
- **Surface (`#ffffff` light, `#15171a` dark).** Cards and panels. Menus in dark are `#191b1f`.
- **On-surface (`#121418` light, `#f3f5f9` dark).** Text.
- **Secondary (`#5c616b` light, `#959aa3` dark).** Quieter text: timestamps, hints, the other speaker's name.
- **Border (`#e4e6ea` light, `#22252a` dark).** Dividers between rows only. Edges of cards and menus are shadows.
- **Ring (`oklch(0.52 0.11 172)` light, `oklch(0.8 0.15 168)` dark).** The keyboard focus outline.
- **Status.** Error `oklch(0.545 0.225 28.5)`, success `oklch(0.627 0.17 149.2)`, warning `oklch(0.65 0.157 58.3)`. Charts use the fixed Kosmos chart palette.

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

Every surface has a 1px rim of light in dark, close to today's white window edge. Dark cards catch a faint light at the top. Dialogs in dark carry a faint accent glow.

**Glass on the desktop.** Every window is dark (`.dark` on its `html`). The window shell (header, Ask, Listen, Screenshot) is glass: the dark page color at 66%, with a 24px background blur. Settings, the Plan menu and the recovery toast use the stronger level, 85%. The window edge is the preset's dark menu shadow, so the rim draws the edge in place of today's white 40% line. Everything inside a window (buttons, fields, menus, dialogs) is solid Kosmos in dark colors. `packages/ui/styles/glass.css` holds the two levels, and only the desktop loads it.

Night is the best fit for dark glass. The rim keeps every window edge visible over a bright or a busy screen, and the glow makes keyboard focus easy to see during a call.

## Shapes

The radius base is `0.5rem`. Every step follows from it.

| Step | Size | Use |
| --- | --- | --- |
| checkbox | 2px | Checkboxes |
| item | 4px | Rows inside menus and the sidebar |
| segment | 6px | Segments inside a segmented control |
| control | 8px | Buttons, text fields, tooltips |
| overlay | 12px | Menus, dialogs, toasts, the Ask and Listen windows |
| card | 14px | Cards and stat tiles |
| sheet | 16px | The top of a bottom sheet |
| full | pill | The desktop header, badges, radios |

This preset's own shape rules, which reach Kosmos components by their `data-slot` name:

- Focus glows (a soft drop shadow in the ring color) on sidebar items and links.
- The current sidebar item is a raised key.
- Table heads are uppercase and tracked, with tabular figures.
- Badges take 6px corners, not pills.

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

**Motion.** Quick: 120ms for small changes, 160ms base, 200ms for menus and dialogs. Every move turns off when the system asks for reduced motion.

## Do's and Don'ts

- Do use one primary button per view. Every other button is secondary or ghost.
- Do keep the glass on the window shell only, and keep controls inside it solid.
- Do take every color from a token. A literal color fails the theme tests.
- Don't edit `packages/ui/styles/presets/*.css` by hand. Regenerate it from Kosmos.
- Don't use "preset" alone in code or docs. Say "Kosmos preset" or "Whisper Preset".
- Don't use mint for success messages. Success stays the green status color.
