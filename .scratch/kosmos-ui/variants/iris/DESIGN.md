---
version: alpha
name: Whisper (Iris)
description: "Neutral grays on a white page with a light gray sidebar, a soft black in dark, raised keys and pills, and a blue-violet accent, in Geist. The desktop windows are dark glass over the screen."

colors:
  primary: "#4124fb"
  on-primary: "#ffffff"
  primary-dark: "#6249ff"
  neutral: "#ffffff"
  neutral-dark: "#161616"
  surface: "#fafafa"
  surface-dark: "#1b1d20"
  popover-dark: "#161616"
  on-surface: "#121212"
  on-surface-dark: "#f9fbff"
  secondary: "#6b6b6b"
  secondary-dark: "#a4a4a4"
  border: "#ededed"
  border-dark: "#232323"
  ring: "#4124fb"
  ring-dark: "#7a66ff"
  accent-text-dark: "#9585ff"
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
    fontWeight: 500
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

# Whisper with the Kosmos Iris preset

This is what Whisper's design file would say if the owner picks the Kosmos Iris preset. It covers the dashboard (`whisper_web/`) and the desktop windows (`src/renderer/`). After the migration, the chosen file replaces `whisper_web/DESIGN.md` and `src/renderer/DESIGN.md` as `packages/ui/DESIGN.md`. The full token list, every shadow included, is in the Kosmos UI repo at `public/r/preset-iris/DESIGN.md`.

## Overview

Neutral grays on a white page with a light gray sidebar, a soft black page in dark, and a deep blue-violet accent. The current page in navigation is a raised key. Tags and segments are pills, panels round to 10px, and side drawers are flush, full-height sheets. It is the closest of the five to today's dashboard.

Whisper has two faces. The desktop windows float over a live call, always dark, as glass: a tint over a blurred view of the screen behind. The dashboard opens after the call to read sessions and change settings, in light mode. Both use the same Kosmos components and the same preset file, so a button looks the same in both.

Iris's light mode matches today's white dashboard. Dark mode is optional.

## Colors

- **Primary (`#4124fb` light, `#6249ff` dark).** The accent. Blue-violet, close to today's Whisper blue and clear of every status color. It fills the one main button per view, switches, checkboxes and your own lines in the transcript.
- **Neutral (`#ffffff` light, `#161616` dark).** The page. On the desktop the dark page color is the glass tint.
- **Surface (`#fafafa` light, `#1b1d20` dark).** Cards and panels. Menus in dark are `#161616`.
- **On-surface (`#121212` light, `#f9fbff` dark).** Text.
- **Secondary (`#6b6b6b` light, `#a4a4a4` dark).** Quieter text: timestamps, hints, the other speaker's name.
- **Border (`#ededed` light, `#232323` dark).** Dividers between rows only. Edges of cards and menus are shadows.
- **Ring (`#4124fb` light, `#7a66ff` dark).** The keyboard focus outline.
- **Status.** Error `oklch(0.55 0.225 28.5)`, success `oklch(0.627 0.17 149.2)`, warning `oklch(0.65 0.157 58.3)`. Charts use the fixed Kosmos chart palette.

## Typography

Geist Sans for all text and Geist Mono for code and keyboard keys. This replaces Inter on the dashboard and the system font on the desktop.

- **Headlines.** Page titles 20px (600), section titles 16px (500). The 32px display size is only for the empty and error pages.
- **Body.** 14px on 20px lines: transcript lines, AI answers, settings rows.
- **Labels.** 14px (500) on buttons, 12px for captions, badges and timestamps.

## Layout

- Spacing steps are 4px. A button is 30px tall, a text field 34px, a list row 36px, a card has 16px padding.
- Dashboard: the Kosmos `app-sidebar` on the left, `page-header` at the top of each page, content in one column.
- Desktop: each window has a fixed size set by the main process. Content keeps 12px from the window edge, and the pill header keeps its height.

## Elevation & Depth

Flat, light shadows. The current item is a raised key: white in light, `#2a2a2a` in dark. Dialog and drawer backdrops blur 6px when the system allows motion.

**Glass on the desktop.** Every window is dark (`.dark` on its `html`). The window shell (header, Ask, Listen, Screenshot) is glass: the dark page color at 66%, with a 24px background blur. Settings, the Plan menu and the recovery toast use the stronger level, 85%. The window edge is the preset's dark menu shadow, so the rim draws the edge in place of today's white 40% line. Everything inside a window (buttons, fields, menus, dialogs) is solid Kosmos in dark colors. `packages/ui/styles/glass.css` holds the two levels, and only the desktop loads it.

Iris's neutral dark sits well under glass, its pills match the pill header, and its blurred backdrops already follow the glass idea. Under glass it adds little character of its own. The accent and the raised keys carry it.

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

- The current sidebar item and the selected segment are raised keys. Idle items are gray with fainter icons.
- Badges are tinted pills with a matching border.
- Stat tiles and panels round to 10px.
- Side drawers are flush, full-height sheets with no corners.
- Selected text uses the ring color at 30%.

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

**Motion.** Slow and smooth: 350ms on the larger moves. Every move turns off when the system asks for reduced motion.

## Do's and Don'ts

- Do use one primary button per view. Every other button is secondary or ghost.
- Do keep the glass on the window shell only, and keep controls inside it solid.
- Do take every color from a token. A literal color fails the theme tests.
- Don't edit `packages/ui/styles/presets/*.css` by hand. Regenerate it from Kosmos.
- Don't use "preset" alone in code or docs. Say "Kosmos preset" or "Whisper Preset".
- Don't stack several raised keys in one row. One current item per group.
