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
  avatar-fallback: "#aa47bd"
  scrim: "rgb(0 0 0 / 0.8)"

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
  xl: 12px
  2xl: 16px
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
- **Avatar fallback (#aa47bd):** the fill behind a user's initials (`bg-avatar-fallback`). Whisper's own name; the shadcn avatar used to write it inline.
- **Primary hover:** Primary at 90%, as shadcn's `hover:bg-primary/90`. **Scrim:** black at 80%, the backdrop behind dialogs and the drawer.
- **Success, Warning, the six tints (gray, blue, green, amber, red, violet) and the scrollbar thumb:** Kosmos's own values, light and dark. The dashboard had none; Kosmos's toast, alert and badge variants read them.

Dark values:

| Name                                 | Value   | Name                                    | Value                                       |
| ------------------------------------ | ------- | --------------------------------------- | ------------------------------------------- |
| background, card, popover            | #0a0a0a | secondary, muted, accent, border, input | #262626                                     |
| foreground, primary, card-foreground | #fafafa | muted-foreground                        | #a3a3a3                                     |
| primary-foreground                   | #171717 | destructive                             | #7f1d1d                                     |
| ring                                 | #d4d4d4 | chart 1 to 5                            | #2662d9, #2eb88a, #e88c30, #af57db, #e23670 |

## Typography

One family, **Inter**, loaded by Next's font loader. Every page uses a tight letter spacing of -0.03em, set on the body.

- **Headings:** 30px page titles, 20px section titles, 18px card and dialog titles, all semibold (600). Tailwind sizes `text-3xl`, `text-xl`, `text-lg`.
- **Body:** 14px (`text-sm`), regular. This is the size of most text on the dashboard.
- **Labels:** 14px medium for buttons, tabs and form labels.
- **Captions:** 12px (`text-xs`) for dates, counts and helper text, in Muted Foreground.

The Kosmos components use Kosmos's type roles. The theme sets them to the sizes above, with no letter spacing of their own: `text-caption` 12/16px, `text-small` and `text-body` 14/20px, `text-title` 18px semibold with a line height of 1. A size class on a part (such as `text-lg` on a card title) replaces its role, and with it the role's weight.

## Layout

Spacing is Tailwind 4's scale, a 4px unit, with quarter steps allowed. Cards (Kosmos) pad 16px with 16px between header and content, and 4px between header lines. Pages sit beside a fixed sidebar; related items are grouped in cards, and groups are separated by 16 to 32px. Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` keeps Tailwind 3's behavior, so do not remove those rules.

## Elevation & Depth

Almost flat. Hierarchy comes from 1px borders in Border and from small shadows. Kosmos draws a part's edge as a 1px ring inside its shadow token, so each token is the old shadcn border plus Tailwind's default shadow: `--shadow-control` and `--shadow-field` (Input ring, `shadow-xs`) on secondary buttons, badges, fields and selects; `--shadow-primary` (`shadow-sm`, no ring) on primary buttons; `--shadow-card` (Border ring, `shadow-sm`) on cards and the neutral alert; `--shadow-popover` (Border ring, `shadow-md`) on select menus and toasts; `--shadow-modal` (Border ring, `shadow-lg`) on dialogs and the drawer. Page code still uses Tailwind's `shadow-*` classes.

## Shapes

Soft but not round. **Cards:** `rounded-2xl` (16px). **Dialogs, the drawer, toasts and alerts:** `rounded-xl` (12px). **Buttons, inputs, selects, tabs:** `rounded-lg` (8px, the theme's `--radius`). Page code also uses `rounded-md` (6px). **Small chips and indicators:** `rounded-sm` (4px). **Avatars and pills:** `rounded-full`. The ladder is derived from one `--radius` (0.5rem): lg is the radius, md is 2px less, sm is 4px less.

## Motion

Short and plain. Color changes on buttons and rows use Tailwind's `transition-colors`. The sidebar uses 200 to 300ms with `ease-out`; the page-level reveal may take up to 500ms. The Kosmos parts use Kosmos's motion tokens, with Kosmos's values: durations `instant` 100ms, `fast` 150ms, `base` 200ms, `overlay` 250ms, `slow` 300ms, and the easings `power3-out` (cubic-bezier(0.25, 1, 0.5, 1)) and `smooth-in-out` (cubic-bezier(0.7, 0, 0, 1)). Dialogs fade and scale in over 250ms, the drawer slides in over 300ms; both leave in 150ms. Nothing bounces.

## Components

Only the components the dashboard uses (`components/ui`), installed from Kosmos with the shadcn CLI and changed only through the theme file: button, card, input, badge, alert, avatar, dialog, drawer, select, tabs, separator, toast (plus scroll-area, which dialog, drawer and tabs use). The dashboard's own wrappers on top of them are `confirm-dialog`, `input-dialog` and `toaster` (with `hooks/use-toast.ts`).

- **Buttons:** `primary` (alias `default`), `secondary` (alias `outline`), `destructive` (Secondary fill, Destructive text), `ghost`, `link`. Height 30px (`sm` 24px, `lg` 36px), medium 14px text. Hover moves primary to Primary hover and secondary to Muted. Focus shows a 2px Ring outline. A Button with `href` renders a link.
- **Cards:** Card color, `--shadow-card`, `rounded-2xl`; 16px inner padding.
- **Inputs and selects:** Secondary fill, `--shadow-field`, `rounded-lg`, 34px high.
- **Dialogs and the drawer:** Popover color, `--shadow-modal`, Scrim behind. The drawer docks to the right (`swipeDirection="right"`), 8px from the window edges.
- **Toasts:** bottom right, one at a time, closing after 5 seconds; a `destructive` toast shows an error icon.
- **Badges:** small `rounded-full` pills: `primary`, `secondary` and Kosmos's colored variants.

## Do's and Don'ts

- Do read every value from `app/theme.css` through Tailwind classes.
- Do add a new variable to the theme file (in Kosmos's naming style) when a value has no Kosmos name, and record it here.
- Do keep light and dark in step: every color in `:root` has a partner in `.dark`.
- Don't write a hex, `hsl()`, or pixel radius in a component.
- Don't add shadows heavier than `shadow-lg` or colors outside the chart set.
- Don't change a Kosmos component's classes; change the theme value it reads.
- Don't change a theme value without checking the dashboard screenshots.
