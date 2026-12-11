---
version: alpha
name: Whisper Dashboard
description: "A quiet, neutral web dashboard: white canvas, near-black text, one dark primary, Inter type, soft 8px corners and almost no shadow. A `.dark` block (kept for Kosmos parity, unused) swaps the same names to near-black and light gray."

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
  border: "#e5e5e5"
  input: "#e5e5e5"
  ring: "#0a0a0a"
  chart-1: "#e76e50"
  chart-2: "#2a9d90"
  chart-3: "#274754"
  chart-4: "#e8c468"
  chart-5: "#f4a462"
  avatar-fallback: "#aa47bd"
  scrim: "rgb(0 0 0 / 0.8)"
  surface: "#ffffff"
  canvas: "#f9fafb"
  well: "#f3f4f6"
  line: "#e5e7eb"
  line-strong: "#d1d5db"
  ink: "#111827"
  ink-body: "#1f2937"
  ink-secondary: "#374151"
  ink-muted: "#4b5563"
  ink-subtle: "#6b7280"
  ink-faint: "#9ca3af"
  on-solid: "#ffffff"
  code: "#111827"
  code-foreground: "#f3f4f6"
  session-ink: "#0f172a"
  session-ink-secondary: "#334155"
  session-ink-muted: "#475569"
  session-ink-subtle: "#64748b"
  session-ink-faint: "#94a3b8"
  session-line: "#e2e8f0"
  session-canvas: "#f8fafc"
  session-well: "#f1f5f9"
  session-chip: "#f2f2f2"
  session-backdrop: "#f4f5fa"
  session-loading: "#fdfcf9"
  session-link: "#3146ff"
  session-link-hover: "#1f2cf3"
  settings-canvas: "#fafaf9"
  sidebar: "#ffffff"
  sidebar-foreground: "#282828"
  sidebar-accent: "#f2f2f2"
  sidebar-hover: "#f7f7f7"
  sidebar-border: "#e5e5e5"
  sidebar-separator: "#d9d9d9"
  sidebar-logo: "#000000"
  bubble-user: "#007aff"
  bubble-other: "#e5e5ea"
  info-wash: "#eff6ff"
  info-tint: "#dbeafe"
  info-border: "#93c5fd"
  info-accent: "#3b82f6"
  info: "#2563eb"
  info-strong: "#1d4ed8"
  info-ink: "#1e40af"
  positive-tint: "#dcfce7"
  positive: "#16a34a"
  positive-ink: "#166534"
  negative-wash: "#fef2f2"
  negative: "#dc2626"
  negative-ink: "#7f1d1d"
  caution-tint: "#fef9c3"
  caution-ink: "#854d0e"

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
  3xl: 24px
  sidebar-toggle: 20px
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

The look of the web dashboard in `whisper_web`: activity, settings and personalize pages. The values below are today's; this file records them and does not change them.

**The theme file is the one place for values.** Every color, radius, shadow and Tailwind default listed here lives in `app/theme.css`, under the variable names of Kosmos's `tokens` item (`--background`, `--primary`, `--border`, `--ring`, ...). Components never write a color, radius or shadow value themselves: they use Tailwind classes that read the theme (`bg-card`, `text-muted-foreground`, `rounded-lg`). To change a look, change the theme file, then this file in the same change.

## Overview

Calm and neutral, like a notes app: white pages, black text, gray borders, and one dark primary button color. Nothing competes with the user's own content (transcripts, answers, session summaries). Color is rare: it shows up in destructive actions and a few status colors. The `.dark` block and the five chart colors are kept for Kosmos parity but unused: nothing in the dashboard sets the `.dark` class or draws a chart.

## Colors

Light values; the dark values follow in the table. All names come from Kosmos. Neutral grays are shadcn's neutral scale, written in the theme as `hsl()` colors.

- **Background (#ffffff) and Foreground (#0a0a0a):** the page and its text.
- **Card, Popover (#ffffff):** surfaces that sit on the page. Same color as the page; the border separates them.
- **Primary (#171717) with Primary Foreground (#fafafa):** the main button and active states.
- **Secondary, Muted, Accent (#f5f5f5):** quiet fills for secondary buttons, hover rows and tab backgrounds. Accent Foreground (#171717) is kept for Kosmos parity and unused. Muted Foreground (#737373) is secondary text and captions.
- **Destructive (#ef4444):** delete and sign-out confirmations, error text.
- **Border and Input (#e5e5e5):** every divider and field edge, and the default border color: `globals.css` sets `border-border` on every element and on `::before`, `::after`, `::backdrop` and `::file-selector-button`. **Ring (#0a0a0a):** the focus ring.
- **Chart 1 to 5:** the series colors, in this order. Kept for Kosmos parity (`theme.test.ts` pins them); no chart uses them.
- **Default focus-ring color:** `rgb(59 130 246 / 0.5)`, what Tailwind 3 drew for a bare `ring-*` class. Kept so older pages look the same.
- **Avatar fallback (#aa47bd):** the fill behind a user's initials (`bg-avatar-fallback`). Whisper's own name; the shadcn avatar used to write it inline.
- **Primary hover:** Primary at 90%, as shadcn's `hover:bg-primary/90`. **Scrim:** black at 80%, the backdrop behind dialogs and the drawer.
- **Success, Warning, the six tints (gray, blue, green, amber, red, violet) and the scrollbar thumb:** Kosmos's own values, light and dark. The dashboard had none; Kosmos's toast and badge variants read them.

### Page colors

The pages (activity, session details, settings, personalize, login) and the sidebar have their own look, older than the shadcn tokens: Tailwind 3's gray, slate and stone, a few colored families and some hex values. Each is a named token in the theme's last `@theme` block, with its value unchanged; a page reads it by name (`bg-canvas`, `text-ink-subtle`, `border-session-line`). Two roles may share a value (Surface and On solid are both white). These are light only, as the pages have always been: they have no `.dark` partner.

- **Page neutrals:** Surface (#ffffff, cards and the main area), Canvas (#f9fafb, page backgrounds, table heads, row hover), Well (#f3f4f6, skeletons, inline code, quiet chips), Line (#e5e7eb, card edges and dividers, used by name as `border-line`; not the default border color), Line strong (#d1d5db, field edges and hover edges). Text steps down from Ink (#111827, titles and values) through Ink body (#1f2937), Ink secondary (#374151), Ink muted (#4b5563, also the page spinners) and Ink subtle (#6b7280) to Ink faint (#9ca3af, also the input placeholder). On solid (#ffffff) is text on a colored fill.
- **Code blocks:** Code (#111827) with Code foreground (#f3f4f6).
- **Session pages:** the session ink ladder (#0f172a, #334155, #475569, #64748b, #94a3b8), Session line (#e2e8f0), Session canvas and Session well (#f8fafc, #f1f5f9; also the details page's gradient), Session chip (#f2f2f2, the header's chips), Session backdrop (#f4f5fa) and Session link (#3146ff, hover #1f2cf3) on "Session not found", Session loading (#fdfcf9).
- **Settings canvas (#fafaf9):** the settings pages' background.
- **Sidebar (Kosmos's sidebar names):** Sidebar (#ffffff), Sidebar foreground (#282828), Sidebar accent (#f2f2f2, the current item), Sidebar hover (#f7f7f7), Sidebar border (#e5e5e5), Sidebar separator (#d9d9d9), Sidebar logo (#000000).
- **Bubbles:** Bubble user (#007aff) and Bubble other (#e5e5ea) in transcripts.
- **Status and accents:** Info (#2563eb, links) with Info wash, tint, border, accent, strong and ink (#eff6ff, #dbeafe, #93c5fd, #3b82f6, #1d4ed8, #1e40af); Positive (#16a34a) with tint and ink (#dcfce7, #166534); Negative (#dc2626) with wash and ink (#fef2f2, #7f1d1d); Caution tint and ink (#fef9c3, #854d0e).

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

Almost flat. Hierarchy comes from 1px borders in Border and from small shadows. Kosmos draws a part's edge as a 1px ring inside its shadow token, so each token is the old shadcn border plus Tailwind's default shadow: `--shadow-control` and `--shadow-field` (Input ring, `shadow-xs`) on secondary buttons, badges, fields and selects; `--shadow-primary` (`shadow-sm`, no ring) on primary buttons; `--shadow-card` (Border ring, `shadow-sm`) on cards; `--shadow-popover` (Border ring, `shadow-md`) on select menus and toasts; `--shadow-modal` (Border ring, `shadow-lg`) on dialogs and the drawer. Page code uses `shadow-xs`, `shadow-md` and `shadow-lg`, declared in the theme at Tailwind's values, and `shadow-session-notice` (`0 30px 90px -50px rgba(15, 23, 42, 0.45)`) on the "Session not found" card.

## Shapes

Soft but not round. **Cards:** `rounded-2xl` (16px). **Dialogs, the drawer and toasts:** `rounded-xl` (12px). **Buttons, inputs, selects, tabs:** `rounded-lg` (8px, the theme's `--radius`). Page code also uses `rounded-md` (6px). **Small chips and indicators:** `rounded-sm` (4px). **Avatars and pills:** `rounded-full`. The ladder is derived from one `--radius` (0.5rem): lg is the radius, md is 2px less, sm is 4px less. Above it, `rounded-xl` (12px), `rounded-2xl` (16px) and `rounded-3xl` (24px, the drawer's docked edge and "Session not found") are declared in the theme at Tailwind's values, and `rounded-sidebar-toggle` (20px) rounds the collapsed sidebar's open button.

## Motion

Short and plain. Color changes on buttons and rows use Tailwind's `transition-colors`. The sidebar's hover and color changes use 200 to 300ms with `ease-out`; opening or closing it (its width and the settings submenu) takes 500ms, and its labels fade over 300ms. The "Session not found" card rises in over 500ms. The Kosmos parts use Kosmos's motion tokens, with Kosmos's values: durations `instant` 100ms, `fast` 150ms, `base` 200ms, `overlay` 250ms, `slow` 300ms, and the easings `power3-out` (cubic-bezier(0.25, 1, 0.5, 1)) and `smooth-in-out` (cubic-bezier(0.7, 0, 0, 1)). Dialogs fade and scale in over 250ms, the drawer slides in over 300ms; both leave in 150ms. Nothing bounces.

## Components

Only the components the dashboard uses (`components/ui`), installed from Kosmos with the shadcn CLI and changed only through the theme file: button, card, input, badge, avatar, dialog, drawer, select, tabs, toast (plus scroll-area, which dialog, drawer and tabs use). The dashboard's own wrappers on top of them live in `components/shared`: `confirm-dialog` and `app-toaster` (with `hooks/use-toast.ts`), next to `loading-screen` (the one full-page spinner), `try-again`, `run-after` and `load-more-sentinel`.

- **Buttons:** `primary` (alias `default`), `secondary` (alias `outline`), `destructive` (Secondary fill, Destructive text), `ghost`, `link`. Height 30px (`sm` 24px, `lg` 36px), medium 14px text. Hover moves primary to Primary hover and secondary to Muted. Focus shows a 2px Ring outline. A Button with `href` renders a link.
- **Cards:** Card color, `--shadow-card`, `rounded-2xl`; 16px inner padding.
- **Inputs and selects:** Secondary fill, `--shadow-field`, `rounded-lg`, 34px high.
- **Dialogs and the drawer:** Popover color, `--shadow-modal`, Scrim behind. The drawer docks to the right (`swipeDirection="right"`), 8px from the window edges.
- **Toasts:** bottom right, one at a time, closing after 5 seconds; an `error` toast shows an error icon. They sit in a `z-60` layer (`components/shared/app-toaster.tsx`), so a toast fired from the drawer or a dialog shows above it.
- **Badges:** small `rounded-full` pills: `primary`, `secondary` and Kosmos's colored variants.
- **A failed load:** `try-again` shows what failed in Ink ("Could not load your meetings.") above a "Try again" button drawn as an underlined Info strong link, which loads it again. The Could-not-reach-the-desktop screen, the activity lists, the search results and the session details use it; personalize does not yet. The activity totals show "—" instead of zeros. A failed next page keeps the items already shown.

## Do's and Don'ts

- Do read every value from `app/theme.css` through Tailwind classes.
- Do add a new variable to the theme file (in Kosmos's naming style) when a value has no Kosmos name, and record it here.
- Do keep light and dark in step: every color in `:root` has a partner in `.dark`. The page colors are light only and live in `@theme`, not `:root`.
- Don't write a hex, `hsl()`, a Tailwind palette class (`text-gray-500`), an arbitrary shadow or a pixel radius in a page or component; `__tests__/theme.test.ts` fails on them. The Kosmos parts in `components/ui` are Kosmos's source and keep its classes (the avatar's `outline-black/10` edge is Kosmos's own).
- Don't add shadows heavier than `shadow-lg` or colors outside the tokens above.
- Don't change a Kosmos component's classes; change the theme value it reads.
- Don't change a theme value without checking the dashboard screenshots.
