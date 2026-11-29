---
version: alpha
name: Whisper Dashboard
description: "A quiet, neutral web dashboard: white canvas, near-black text, one dark primary, Inter type, soft 8px corners and almost no shadow. Dark mode swaps the same names to near-black and light gray."

colors:
  background: "#ffffff"
  foreground: "#0a0a0a"
  card: "#ffffff"
  card-foreground: "#0a0a0a"
  popover: "#ffffff"
  popover-foreground: "#0a0a0a"
  primary: "#171717"
  primary-foreground: "#fafafa"
  secondary: "#f5f5f5"
  secondary-foreground: "#171717"
  muted: "#f5f5f5"
  muted-foreground: "#737373"
  accent: "#f5f5f5"
  accent-foreground: "#171717"
  destructive: "#ef4444"
  destructive-foreground: "#fafafa"
  border: "#e5e5e5"
  input: "#e5e5e5"
  ring: "#0a0a0a"
  chart-1: "#e76e50"
  chart-2: "#2a9d90"
  chart-3: "#274754"
  chart-4: "#e8c468"
  chart-5: "#f4a462"
  subtle-bg: "#f8f7f4"
  subtle-active-bg: "#e7e5e4"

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
    fontWeight: 600
    lineHeight: 1.55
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
  sm: 4px
  md: 6px
  lg: 8px
  full: 9999px

spacing:
  unit: 4px
  card-padding: 24px

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 36px
    padding: 16px
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 36px
    padding: 16px
  button-destructive:
    backgroundColor: "{colors.destructive}"
    textColor: "{colors.destructive-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 36px
    padding: 16px
  button-outline:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 36px
    padding: 16px
  button-outline-hover:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-foreground}"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "{spacing.card-padding}"
  input-field:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: 36px
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
  caption:
    backgroundColor: "{colors.background}"
    textColor: "{colors.muted-foreground}"
    typography: "{typography.caption}"
---

# Whisper Dashboard

The look of the web dashboard in `whisper_web`: activity, settings, personalize, help and download pages. The values below are today's; this file records them and does not change them.

**The theme file is the one place for values.** Every color, radius and Tailwind default listed here lives in `app/theme.css`, under the variable names of Kosmos's `tokens` item (`--background`, `--primary`, `--border`, `--ring`, ...). Components never write a color, radius or shadow value themselves: they use Tailwind classes that read the theme (`bg-card`, `text-muted-foreground`, `rounded-lg`). To change a look, change the theme file, then this file in the same change.

## Overview

Calm and neutral, like a notes app: white pages, black text, gray borders, and one dark primary button color. Nothing competes with the user's own content (transcripts, answers, session summaries). Color is rare: it shows up in the five chart colors and in destructive actions. The dark mode keeps the same structure on a near-black canvas and is switched by the `.dark` class on the page root.

## Colors

Light values; the dark values follow in the table. All names come from Kosmos. Neutral grays are shadcn's neutral scale, written in the theme as `hsl()` colors.

- **Background (#ffffff) and Foreground (#0a0a0a):** the page and its text.
- **Card, Popover (#ffffff):** surfaces that sit on the page. Same color as the page; the border separates them.
- **Primary (#171717) with Primary Foreground (#fafafa):** the main button and active states.
- **Secondary, Muted, Accent (#f5f5f5):** quiet fills for secondary buttons, hover rows and tab backgrounds. Muted Foreground (#737373) is secondary text and captions.
- **Destructive (#ef4444):** delete and sign-out confirmations, error text.
- **Border and Input (#e5e5e5):** every divider and field edge. **Ring (#0a0a0a):** the focus ring.
- **Chart 1 to 5:** the series colors, in this order.
- **Subtle background (#f8f7f4) and Subtle active background (#e7e5e4):** Whisper's own warm gray for the sidebar. Kosmos has no such name, so these keep their own, in Kosmos's naming style.
- **Destructive Foreground:** Kosmos has no such variable. The dashboard keeps it (#fafafa light, same in dark) for text on a destructive fill.
- **Default focus-ring color:** `rgb(59 130 246 / 0.5)`, what Tailwind 3 drew for a bare `ring-*` class. Kept so older pages look the same.

Dark values:

| Name | Value | Name | Value |
| --- | --- | --- | --- |
| background, card, popover | #0a0a0a | secondary, muted, accent, border, input | #262626 |
| foreground, primary, card-foreground | #fafafa | muted-foreground | #a3a3a3 |
| primary-foreground | #171717 | destructive | #7f1d1d |
| ring | #d4d4d4 | chart 1 to 5 | #2662d9, #2eb88a, #e88c30, #af57db, #e23670 |

## Typography

One family, **Inter**, loaded by Next's font loader. Every page uses a tight letter spacing of -0.03em, set on the body.

- **Headings:** 30px page titles, 20px section titles, 18px card and dialog titles, all semibold (600). Tailwind sizes `text-3xl`, `text-xl`, `text-lg`.
- **Body:** 14px (`text-sm`), regular. This is the size of most text on the dashboard.
- **Labels:** 14px medium for buttons, tabs and form labels.
- **Captions:** 12px (`text-xs`) for dates, counts and helper text, in Muted Foreground.

## Layout

Spacing is Tailwind 4's scale, a 4px unit, with quarter steps allowed. Cards pad 24px (`p-6`) with 6px of space between their header lines. Pages sit beside a fixed sidebar; related items are grouped in cards, and groups are separated by 16 to 32px. Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` keeps Tailwind 3's behavior, so do not remove those rules.

## Elevation & Depth

Almost flat. Hierarchy comes from 1px borders in Border and from small shadows: `shadow-xs` on buttons and fields, `shadow-sm` on cards, `shadow-md` and `shadow-lg` only on floating things (menus, dialogs, the search popup). Shadows are Tailwind's defaults and are not tuned per component.

## Shapes

Soft but not round. **Cards and dialogs:** `rounded-lg` (8px, the theme's `--radius`). **Buttons, inputs, selects:** `rounded-md` (6px). **Small chips and indicators:** `rounded-sm` (4px). **Avatars and pills:** `rounded-full`. The ladder is derived from one `--radius` (0.5rem): lg is the radius, md is 2px less, sm is 4px less.

## Motion

Short and plain. Color changes on buttons and rows use Tailwind's `transition-colors`. Panels, the sidebar and the search popup use 200 to 300ms with `ease-out`; the page-level reveal may take up to 500ms. Nothing bounces.

## Components

Only the components the dashboard uses today (`components/ui`): button, card, input, badge, alert, avatar, dialog, sheet, select, tabs, separator, toast.

- **Buttons:** `default` (primary), `secondary`, `destructive`, `outline`, `ghost`, `link`. Height 36px (`sm` 32px, `lg` 40px), medium 14px text. Hover softens the fill (primary and destructive at 90%, secondary at 80%) or fills with Accent for outline and ghost. Focus shows a 1px Ring outline.
- **Cards:** Card color, 1px Border, `rounded-lg`, `shadow-sm`; 24px inner padding.
- **Inputs:** Background color, Input-colored 1px border, `rounded-md`, 36px high.
- **Dialogs, sheets, popovers:** Popover color, Border edge, `shadow-lg`.
- **Badges:** small `rounded-full` pills in Primary, Secondary or Destructive fills.

## Do's and Don'ts

- Do read every value from `app/theme.css` through Tailwind classes.
- Do add a new variable to the theme file (in Kosmos's naming style) when a value has no Kosmos name, and record it here.
- Do keep light and dark in step: every color in `:root` has a partner in `.dark`.
- Don't write a hex, `hsl()`, or pixel radius in a component.
- Don't add shadows heavier than `shadow-lg` or colors outside the chart set.
- Don't change a theme value without checking the dashboard screenshots.
