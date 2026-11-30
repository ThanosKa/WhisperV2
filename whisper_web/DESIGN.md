---
version: alpha
name: Whisper Dashboard
description: "Kosmos's Soft preset: a cool gray page, white cards floating on deep soft shadows under a 16px radius, pill tags and navigation, and one blue accent for the main action, focus and links. Inter type at the dashboard's own sizes. Dark mode swaps the same names to cool near-blacks."

colors:
  background: "#f5f6f8"
  foreground: "#1c1f24"
  card: "#ffffff"
  card-foreground: "#1c1f24"
  popover: "#ffffff"
  popover-foreground: "#1c1f24"
  primary: "oklch(0.537 0.232 261.9)"
  primary-foreground: "#ffffff"
  secondary: "#ffffff"
  secondary-foreground: "#1c1f24"
  muted: "#eef0f3"
  muted-foreground: "#5f6670"
  accent: "oklch(0.45 0.03 262 / 0.06)"
  accent-foreground: "#1c1f24"
  accent-text: "oklch(0.537 0.232 261.9)"
  destructive: "oklch(0.55 0.225 28.5)"
  success: "oklch(0.627 0.17 149.2)"
  warning: "oklch(0.65 0.157 58.3)"
  border: "#e8eaee"
  input: "#dfe2e7"
  ring: "#1f6bff"
  sidebar: "#f5f6f8"
  sidebar-accent: "#ffffff"
  chart-1: "oklch(0.602 0.201 255.8)"
  chart-2: "oklch(0.65 0.188 47)"
  chart-3: "oklch(0.62 0.17 149)"
  chart-4: "oklch(0.588 0.28 303.8)"
  chart-5: "oklch(0.63 0.135 81)"
  scrim: "oklch(0.3 0.02 262 / 0.28)"
  code: "#1c1f24"
  code-foreground: "#f5f6f8"
  avatar-fallback: "#aa47bd"
  avatar-fallback-foreground: "#ffffff"

typography:
  heading-page:
    fontFamily: Inter
    fontSize: 30px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.03em
  heading-section:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: -0.03em
  title:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: 550
    lineHeight: 1
    letterSpacing: -0.03em
  body:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43
    letterSpacing: -0.03em
  label:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.43
    letterSpacing: -0.03em
  caption:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.33
    letterSpacing: -0.03em

rounded:
  sm: 10px
  md: 14px
  lg: 16px
  xl: 20px
  2xl: 22px
  pill: 20px
  overlay: 28px
  full: 9999px

spacing:
  unit: 4px
  card-padding: 16px

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    height: 30px
    padding: 10px
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    height: 30px
    padding: 10px
  button-destructive:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.destructive}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    height: 30px
    padding: 10px
  button-secondary-hover:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.secondary-foreground}"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.2xl}"
    padding: "{spacing.card-padding}"
  input-field:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    height: 34px
  sidebar-item-current:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.pill}"
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
  caption:
    backgroundColor: "{colors.background}"
    textColor: "{colors.muted-foreground}"
    typography: "{typography.caption}"
---

# Whisper Dashboard

The look of the web dashboard in `whisper_web`: activity, settings, personalize, help, download and login pages. It is Kosmos's **Soft** preset, the default `preset-soft` item (with accent, default density, 16px radius), plus a few Whisper additions.

**The theme is the one place for values.** Every color, radius, shadow, type weight and motion value listed here lives in `app/theme.css` and the preset file it imports from `app/presets/`, under the variable names of Kosmos's `tokens` item (`--background`, `--primary`, `--border`, `--ring`, ...). Components never write a color, radius or shadow value themselves: they use Tailwind classes that read the theme (`bg-card`, `text-muted-foreground`, `rounded-lg`). To change a look, change the theme or preset file, then this file in the same change.

**Switching preset.** `app/theme.css` imports one file from `app/presets/` (`@import "./presets/soft.css";`); change that one line to `./presets/original.css` to go back to the dashboard's look before Soft (shadcn neutral grays, 8px radius). Every preset file sets the same variables in the same five blocks, so nothing else changes. To add another Kosmos preset, copy `soft.css` and fill each block from that preset's `kosmos-ui/public/r/preset-<name>.json` (`cssVars.theme`, `cssVars.light`, `cssVars.dark`, `css`); then rewrite the values in this file.

## Overview

Cushions on a cool paper desk: a light cool-gray page, white cards that float on deep, diffuse shadows instead of hairline rings, and pills for badges, the sidebar items and the activity tabs. One blue accent fills the main action (primary buttons, the user's chat bubble, the selected preset) and colors focus, links and the AI icon; everything else is gray, so the user's own content (transcripts, answers, session summaries) stays in front. Color beyond the accent shows up only in the chart colors, the status tints and destructive actions. Dark mode keeps the same structure on cool near-blacks and is switched by the `.dark` class on the page root.

## Colors

Light values; the dark values follow in the table. All names come from Kosmos, with the Soft values from `preset-soft.json`.

- **Background (#f5f6f8) and Foreground (#1c1f24):** the page and its text. The sidebar shares the page color (`--sidebar`) and has no edge (`--sidebar-border` is transparent).
- **Card, Popover (#ffffff):** surfaces that sit on the page: cards, stat tiles, the session list, dialogs and the drawer. Their shadow, not a border, separates them.
- **Primary (blue, oklch(0.537 0.232 261.9)) with Primary Foreground (#ffffff):** the one filled action per view, the user's chat bubble, the selected preset and the active settings tab underline. **Primary hover** is Primary 0.04 darker in light, Primary at 90% in dark (Kosmos's).
- **Accent text (the same blue):** links, the "Desktop app detected" note and the AI response icon.
- **Secondary (#ffffff):** secondary buttons and fields. **Muted (#eef0f3):** quiet fills (the activity tab track, inline code, table heads, the saved-instructions panel, skeletons, session-header chips). **Muted Foreground (#5f6670):** secondary text, captions and loading spinners. **Accent:** the see-through hover on ghost buttons.
- **Destructive:** delete and sign-out confirmations, error text, the over-limit text on Personalize. **Success:** the plan check marks on Billing. **Warning:** Kosmos's value; Kosmos's toast and alert read it.
- **Border (#e8eaee):** dividers, and the default color of every border without a color class. **Input (#dfe2e7):** field edges and a stronger hover border. **Ring (#1f6bff):** the focus ring. A bare `ring-*` class draws Ring at 50% (`--default-ring-color`).
- **Chart 1 to 5:** the series colors, in this order.
- **Tints (gray, blue, green, amber, red, violet):** Kosmos's own values, the same under every preset. The meeting and question badges (blue, green), the login sync states (blue, green, red), the character counter (blue, red), the Default preset tag (amber), the Help and Download page icons, and Kosmos's toast, alert and badge variants.
- **Scrim:** the cool gray backdrop behind dialogs and the drawer. **Scrollbar thumb:** Kosmos's.
- **Whisper additions, in Kosmos's naming style:**
  - **Code and Code Foreground:** code blocks. They read Foreground and Background (in dark, Background and Foreground), so a code block is dark on the light page and follows any preset.
  - **Avatar fallback (#aa47bd) with Avatar fallback foreground (#ffffff):** the fill behind a user's initials. Whisper's own purple, the same under every preset.

Dark values (chart 1 to 5 are brighter versions of the light ones, in `presets/soft.css`):

| Name                | Value                      | Name        | Value                     |
| ------------------- | -------------------------- | ----------- | ------------------------- |
| background, sidebar | #15171c                    | card        | #1d2027                   |
| popover             | #22262e                    | secondary   | #23272f                   |
| muted               | #272b34                    | foreground  | #eceef2                   |
| muted-foreground    | #a0a7b3                    | border      | #2a2e37                   |
| input               | #363b46                    | primary     | oklch(0.55 0.2 262)       |
| ring, accent-text   | #6ea1ff                    | destructive | oklch(0.715 0.165 22.1)   |
| accent              | oklch(0.9 0.02 262 / 0.07) | scrim       | oklch(0.1 0.02 262 / 0.6) |

## Typography

One family, **Inter**, loaded by Next's font loader. Every page uses a tight letter spacing of -0.03em, set on the body.

- **Headings:** 30px page titles, 20px section titles, 18px card and dialog titles. Page code sets their weight with Tailwind classes (`font-semibold`, `font-bold`).
- **Body:** 14px (`text-sm`), regular. This is the size of most text on the dashboard.
- **Labels:** 14px medium for buttons, tabs and form labels.
- **Captions:** 12px (`text-xs`) for dates, counts and helper text, in Muted Foreground.

The Kosmos components use Kosmos's type roles. The theme sets them to the sizes above, with no letter spacing of their own: `text-caption` 12/16px, `text-small` and `text-body` 14/20px, `text-title` 18px with a line height of 1. The title weight is Soft's 550. A size class on a part (such as `text-lg` on a card title) replaces its role, and with it the role's weight.

## Layout

Spacing is Tailwind 4's scale, a 4px unit, with quarter steps allowed. Cards (Kosmos) pad 16px with 16px between header and content, and 4px between header lines. Pages sit beside a fixed sidebar; related items are grouped in cards, and groups are separated by 16 to 32px. Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` keeps Tailwind 3's behavior, so do not remove those rules.

## Elevation & Depth

Soft surfaces float. Kosmos draws a part's edge inside its shadow token, and Soft makes those shadows deep and tinted with the page's cool gray: `--shadow-card` on cards, `--shadow-popover` on select menus, toasts and the "Session not found" card, `--shadow-modal` on dialogs and the drawer. Controls keep Kosmos's own shadows, which Soft does not change: `--shadow-control` (a 1px Foreground-tinted ring and a hairline drop) on secondary buttons, badges and the current sidebar item, `--shadow-field` (a 1px Input ring) on fields and selects, and `--shadow-primary` (a darker ring with a soft inner highlight) on primary buttons. Page code still uses Tailwind's `shadow-xs` to `shadow-lg` classes.

## Shapes

Round and soft. The ladder is Kosmos's, derived from one `--radius` (1rem): **sm** 10px, **md** 14px, **lg** 16px (buttons, inputs, selects, tabs and most page boxes), **xl** 20px (toasts, alerts), **2xl** 22px (Kosmos cards). Soft's component rules (in `presets/soft.css`, keyed on Kosmos's `data-slot` names) make badges, the sidebar items and the activity tabs 20px pills (`--soft-pill`), and dialogs and the side drawer 28px. The sidebar items and the activity tabs carry Kosmos's slot names (`sidebar-menu-button`, `sidebar-submenu-trigger`, `sidebar-submenu-button`, `segmented-control`, `segmented-control-item`, and `data-active` on the current item) so the preset reaches them. **Avatars:** `rounded-full`.

## Motion

Short and plain, a little slower than Kosmos's default. Tailwind's default transition is 180ms (Soft's), on Tailwind's default easing. The sidebar uses 200 to 300ms with `ease-out`; the page-level reveal may take up to 500ms. The Kosmos parts use Kosmos's motion tokens at Soft's values: durations `instant` 120ms, `fast` 180ms, `base` 260ms, `overlay` 320ms, `slow` 380ms, and the easings `power3-out` (cubic-bezier(0.22, 1, 0.36, 1)) and `smooth-in-out` (cubic-bezier(0.7, 0, 0, 1)). Dialogs fade and scale in over 320ms, the drawer slides in over 380ms; both leave in 180ms. Nothing bounces.

## Components

Only the components the dashboard uses (`components/ui`), installed from Kosmos with the shadcn CLI and changed only through the theme: button, card, input, badge, alert, avatar, dialog, drawer, select, tabs, separator, toast (plus scroll-area, which dialog, drawer and tabs use). The dashboard's own wrappers on top of them are `confirm-dialog`, `input-dialog` and `toaster` (with `hooks/use-toast.ts`).

- **Buttons:** `primary` (alias `default`), `secondary` (alias `outline`), `destructive` (Secondary fill, Destructive text), `ghost`, `link`. Height 30px (`sm` 24px, `lg` 36px), medium 14px text, `rounded-lg`. Hover moves primary to Primary hover and secondary to Muted. Focus shows a 2px Ring outline. A Button with `href` renders a link. The Download page's plain buttons use the Primary fill too.
- **Cards:** Card color, `--shadow-card`, `rounded-2xl`; 16px inner padding.
- **Inputs and selects:** Secondary fill, `--shadow-field`, `rounded-lg`, 34px high.
- **Dialogs and the drawer:** Popover color, `--shadow-modal`, 28px corners, Scrim behind. The drawer docks to the right (`swipeDirection="right"`), 8px from the window edges.
- **Toasts:** bottom right, one at a time, closing after 5 seconds; a `destructive` toast shows an error icon.
- **Badges:** 20px pills: `primary`, `secondary` and Kosmos's colored variants.
- **Sidebar:** the page color, no edge. Items are pills; hover fills them with Sidebar accent (white), and the current item is a raised white pill (`--shadow-control`).
- **Chat bubbles:** the user's in Primary, the other side's in Muted.

## Do's and Don'ts

- Do read every value from `app/theme.css` and its preset through Tailwind classes.
- Do add a new variable to the theme file (in Kosmos's naming style) when a value has no Kosmos name, derive it from preset tokens where you can, and record it here.
- Do keep the preset files in step: every variable a preset sets, every other preset sets too, in light and dark.
- Don't write a hex, `rgb()`, `hsl()`, a Tailwind palette class (`bg-gray-100`, `text-blue-600`) or a pixel radius in a page or component.
- Don't add shadows heavier than `shadow-lg` or colors outside the chart set and the tints.
- Don't change a Kosmos component's classes; change the theme value it reads.
- Don't change a theme value without checking the dashboard screenshots.
