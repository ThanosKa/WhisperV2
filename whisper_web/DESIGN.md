---
version: alpha
name: Whisper Dashboard
description: "Kosmos UI with the Soft preset: a cool off-white page with white cards (or graphite with lifted cards in dark), near-black text, one blue accent, Inter type with Geist Mono for code, round 16px corners and soft layered shadows. It follows the system's light or dark setting."

colors:
  background: "#f5f6f8"
  foreground: "#1c1f24"
  card: "#ffffff"
  card-foreground: "#1c1f24"
  popover: "#ffffff"
  popover-foreground: "#1c1f24"
  primary: "#0f5ef1"
  primary-foreground: "#ffffff"
  secondary: "#ffffff"
  secondary-foreground: "#1c1f24"
  muted: "#eef0f3"
  muted-foreground: "#5f6670"
  accent-foreground: "#1c1f24"
  accent-text: "#0f5ef1"
  destructive: "#d60009"
  success: "#16a34a"
  warning: "#d37200"
  border: "#e8eaee"
  input: "#dfe2e7"
  ring: "#1f6bff"
  sidebar: "#f5f6f8"
  sidebar-foreground: "#1c1f24"
  sidebar-accent: "#ffffff"
  avatar-fallback: "#aa47bd"
  code: "#111827"
  code-foreground: "#f3f4f6"
  surface: "{colors.card}"
  canvas: "{colors.background}"
  well: "{colors.muted}"
  line: "{colors.border}"
  line-strong: "{colors.input}"
  ink: "{colors.foreground}"
  ink-body: "{colors.foreground}"
  ink-subtle: "{colors.muted-foreground}"
  on-solid: "{colors.primary-foreground}"
  session-ink: "{colors.foreground}"
  session-ink-subtle: "{colors.muted-foreground}"
  session-line: "{colors.border}"
  session-canvas: "{colors.background}"
  session-well: "{colors.muted}"
  session-chip: "{colors.muted}"
  session-backdrop: "{colors.background}"
  session-loading: "{colors.background}"
  session-link: "{colors.accent-text}"
  settings-canvas: "{colors.background}"
  sidebar-separator: "{colors.border}"
  sidebar-logo: "{colors.foreground}"
  bubble-user: "{colors.primary}"
  bubble-other: "{colors.muted}"
  info: "{colors.accent-text}"
  info-accent: "{colors.accent-text}"
  negative: "{colors.destructive}"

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
    fontSize: 16px
    fontWeight: 550
    lineHeight: 1.5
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
  code:
    fontFamily: Geist Mono
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43

rounded:
  sm: 10px
  md: 14px
  lg: 16px
  xl: 20px
  2xl: 22px
  3xl: 26px
  dialog: 28px
  pill: 20px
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

The look of the web dashboard in `whisper_web`: activity, settings and personalize pages. It is Kosmos UI with the **Soft** preset and its blue accent, in light and in dark. The hex values in the front matter are the light ones (the preset writes some in `oklch()`; the hex is the nearest sRGB color).

**Kosmos is the one place for Kosmos values.** `globals.css` imports `@whisper/ui/styles/kosmos.css` (from the shared package `packages/ui`), whose last line imports the preset `styles/presets/soft.css`. Every Kosmos name (`--background`, `--primary`, `--border`, `--radius`, `--shadow-card`, `--text-title`, `--transition-duration-fast`, ...) comes from there, light in `:root` and dark in `.dark`. `app/theme.css` holds only the dashboard's own tokens and redefines no Kosmos name. Components never write a color, radius or shadow value themselves: they use Tailwind classes that read the tokens (`bg-card`, `text-muted-foreground`, `rounded-lg`). To change a look, change the token, then this file in the same change. The preset file is a copy of Kosmos's and is not edited here.

## Overview

Calm and soft, like a notes app with rounded paper: an off-white page, white cards that lift on a soft shadow, near-black text and one blue accent. Nothing competes with the user's own content (transcripts, answers, session summaries). Color is rare: the primary button and links are blue, and red marks destructive actions.

**Light and dark follow the system.** A small script in `app/layout.tsx`, run before the first paint, puts the `.dark` class on `<html>` when `prefers-color-scheme` is dark, and changes it when the system does. `globals.css` sets `color-scheme` to match, so scrollbars and form controls follow too. There is no switch in the dashboard.

## Colors

All names come from Kosmos; the Soft preset sets them.

- **Background (#f5f6f8) and Foreground (#1c1f24):** the page and its text. Dark: #15171c and #eceef2.
- **Card, Popover (#ffffff):** surfaces that sit on the page, set apart by color and shadow. Dark: card #1d2027, popover #22262e.
- **Primary (blue, about #0f5ef1) with Primary Foreground (#ffffff):** the main button, the user's own transcript and question bubbles, and active states. **Accent text:** the same blue (#6ea1ff in dark) for links.
- **Secondary (#ffffff), Muted (#eef0f3), Accent (a 6% blue-gray wash):** quiet fills for secondary buttons, wells, hover rows and tab backgrounds. Muted Foreground (#5f6670, dark #a0a7b3) is secondary text and captions.
- **Destructive (red):** delete confirmations and error text.
- **Border (#e8eaee) and Input (#dfe2e7):** every divider and field edge, and the default border color: `globals.css` sets `border-border` on every element and on `::before`, `::after`, `::backdrop` and `::file-selector-button`. **Ring (#1f6bff):** the focus ring.
- **Success, Warning, the six tints (gray, blue, green, amber, red, violet), Scrim and the scrollbar thumb:** Kosmos's own values, light and dark.
- **Avatar fallback (#aa47bd):** the fill behind a user's initials (`bg-avatar-fallback`). Whisper's own name; the shadcn avatar used to write it inline.
- **Code (#111827) with Code foreground (#f3f4f6):** code blocks in answers and summaries, dark in both modes.

### Page colors

Settings, personalize and login use Kosmos classes directly since ticket 06, the activity and session pages since ticket 05, and the sidebar, search and the full-page loading and error screens since ticket 04. Only Ink faint (the input placeholder in `globals.css`) and the two Code colors still have a reader; every other name below, `rounded-sidebar-toggle`, Avatar fallback and the page shadows are left for ticket 07 to delete. `app/theme.css` points each name at the Kosmos variable for its role:

- **Page neutrals:** Surface is Card; Canvas, Settings canvas and the session canvas, backdrop and loading colors are Background; Well and the session well and chip are Muted; Line and Session line are Border; Line strong is Input.
- **The ink ladder** keeps its five steps: Ink and Ink body are Foreground, Ink subtle is Muted Foreground, Ink secondary and Ink muted are Foreground mixed with Muted Foreground (75% and 35% Foreground), and Ink faint (also the input placeholder) is Muted Foreground mixed 70% with the Background. The session ink ladder is the same. On solid is Primary Foreground.
- **Sidebar:** Sidebar hover is Accent, Sidebar separator is Border, Sidebar logo is Foreground. The sidebar itself reads Kosmos's sidebar names.
- **Bubbles:** Bubble user is Primary, Bubble other is Muted.
- **Status:** Info and Info accent are Accent text, Info strong is Accent text mixed 80% with Foreground, and Info wash, tint, border and ink are Kosmos's blue tint (`tint-blue`, its hover, border and foreground). Positive is the green tint, Negative is Destructive with the red tint as its wash and ink. Session link is Accent text, its hover the Info strong mix.
- **Default focus-ring color:** Ring at 50%, what a bare `ring-*` class draws (Tailwind 3's behavior, kept for older pages).

## Typography

**Inter**, loaded by Next's font loader, is the sans family: Kosmos reads `--font-geist-sans`, and `globals.css` points it at Inter. **Geist Mono** is the mono family (`font-mono`), for numbers and code. Every page uses a tight letter spacing of -0.03em, set on the body.

- **Headings:** 30px page titles and 20px section titles, semibold (600); Tailwind sizes `text-3xl`, `text-xl`. Settings, personalize and login use the Kosmos header instead: a `text-caption` caption over a `text-title` medium heading.
- **Body:** 14px (`text-sm`), regular. This is the size of most text on the dashboard.
- **Labels:** 14px medium for buttons, tabs and form labels.
- **Captions:** 12px (`text-xs`) for dates, counts and helper text, in Muted Foreground.

The Kosmos components use Kosmos's type roles, at Kosmos's sizes: `text-caption` 12/16px, `text-small` 13px, `text-body` 14/20px, `text-title` 16px and `text-heading` 20px, both at the Soft weight 550. A size class on a part (such as `text-lg` on a card title) replaces its role, and with it the role's weight.

## Layout

Spacing is Tailwind 4's scale, a 4px unit, with quarter steps allowed. Cards (Kosmos) pad 16px with 16px between header and content, and 4px between header lines. Every page but login sits beside the Kosmos sidebar (256px, 48px when collapsed to icons; below 768px it becomes a drawer), under a 48px top bar with the sidebar toggle and a breadcrumb; pages fill that area with `min-h-full`, not `min-h-screen`; related items are grouped in cards, and groups are separated by 16 to 32px. Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` keeps Tailwind 3's behavior, so do not remove those rules.

## Elevation & Depth

Soft and layered. Kosmos draws a part's edge as a faint 1px ring inside its shadow token: `--shadow-control` and `--shadow-field` on secondary buttons, badges, fields and selects; `--shadow-primary` on primary buttons; `--shadow-card` (a ring and two long soft shadows) on cards; `--shadow-popover` on select menus and toasts; `--shadow-modal` on dialogs and the drawer. In dark, each adds a faint light top edge and deeper black shadows. Page code uses `shadow-xs`, `shadow-md` and `shadow-lg`, declared in `theme.css` at Tailwind's values. `shadow-session-notice` (`0 30px 90px -50px rgba(15, 23, 42, 0.45)`) is still declared but nothing reads it. A panel is a Muted tray with `--shadow-inset` holding a Card-colored sheet with `--shadow-card`.

## Shapes

Round. Soft's `--radius` is 1rem, and Kosmos derives the ladder from it: `rounded-sm` 10px, `rounded-md` 14px, `rounded-lg` 16px (buttons, inputs, selects, tabs), `rounded-xl` 20px (toasts), `rounded-2xl` 22px (cards), `rounded-3xl` 26px. Soft also rounds dialogs and the drawer to 28px and badges to a 20px pill. **Avatars and pills:** `rounded-full`. `rounded-sidebar-toggle` (20px, in `theme.css`) is still declared but nothing reads it. Page code that used `rounded-md` or `rounded-xl` for small chips now gets the larger Soft values.

## Motion

Short and plain. Color changes on buttons and rows use Tailwind's `transition-colors`, 180ms by Soft's default. The sidebar collapses and expands its width over `slow` with `smooth-in-out`, its labels fade over `fast`, and the settings submenu opens like the Kosmos collapsible. The Kosmos parts use Kosmos's motion tokens at Soft's values: durations `instant` 120ms, `fast` 180ms, `base` 260ms, `overlay` 320ms, `slow` 380ms, and the easings `power3-out` (cubic-bezier(0.22, 1, 0.36, 1)) and `smooth-in-out` (cubic-bezier(0.7, 0, 0, 1)). Nothing bounces.

## Components

Only the components the dashboard uses, from the shared package (`@whisper/ui/components/<name>`, in `packages/ui/components`), installed from Kosmos with the shadcn CLI or copied from its source, and changed only through tokens: button, card, input, textarea, field, radio-group, meter, badge, avatar, dialog, drawer, select, tabs, toast, empty, panel, segmented-control, skeleton, stat-card, tooltip (plus scroll-area, which dialog, drawer and tabs use), sidebar, command, kbd, dropdown-menu, collapsible and separator (which the sidebar uses), and two trimmed Kosmos blocks: `settings` (only `SettingsCard`, the form card on personalize) and `auth-forms` (only `AuthShell`, the login card). Two copies are trimmed further, because the repo's lint bans effects, manual memo and comments: stat-card has no delta or sparkline, segmented-control has no sliding thumb (each item fades its own selected fill in), and the doc comments are gone. The sidebar has no ⌘B shortcut, no resize handle, no `setCollapsible` effect and no effect that closes a submenu popover when the sidebar leaves icon mode (the popover only shows in icon mode anyway): `collapsible` is a `SidebarProvider` prop, and `SidebarContent` takes only an element as `render` (the function form clashes with Next's `tw` prop under `exactOptionalPropertyTypes`); `Separator` drops `tw` for the same reason. The command menu spins `Loader2` (lucide 0.294 has no `LoaderCircle`) and its loading row is an `<output>`. The dashboard's own parts on top of them: `components/layout/app-sidebar` (built from the Kosmos `app-sidebar` block, without the workspace switcher or a user menu) and `components/layout/search-menu` (from the `command-menu` block); and in `components/shared`, `confirm-dialog` and `app-toaster` (with `hooks/use-toast.ts`), next to `loading-screen` (the one full-page spinner, a Muted Foreground `Loader2`), `error-screen`, `run-after` and `load-more-sentinel`.

- **Buttons:** `primary` (alias `default`), `secondary` (alias `outline`), `destructive` (Secondary fill, Destructive text), `ghost`, `link`. Height 30px (`sm` 24px, `lg` 36px), medium 14px text. Hover moves primary to Primary hover and secondary to Muted. Focus shows a 2px Ring outline. A Button with `href` renders a link.
- **Cards:** Card color, `--shadow-card`, `rounded-2xl`; 16px inner padding.
- **Inputs and selects:** Secondary fill, `--shadow-field`, `rounded-lg`, 34px high.
- **Dialogs and the drawer:** Popover color, `--shadow-modal`, Scrim behind, 28px corners. The drawer docks to the right (`swipeDirection="right"`), 8px from the window edges.
- **Sidebar:** the Whisper mark on a Sidebar Primary tile, a Search… button with its ⌘K keys, My Activity, Personalize and a Settings submenu (its tabs, plus Login when signed out), and the account at the bottom (initial, name and email), which opens settings, or login when signed out. The toggle in the top bar collapses it to icons, each with a tooltip.
- **Search:** the Kosmos command dialog: a search field, the results as rows (kind icon, title, start time, kind badge), and a footer with the `#` and `?` keys, the active one in Primary. Arrow keys move through the rows and Enter opens one; Esc closes.
- **Toasts:** bottom right, one at a time, closing after 5 seconds; an `error` toast shows an error icon. They sit in a `z-60` layer (`components/shared/app-toaster.tsx`), so a toast fired from the drawer or a dialog shows above it.
- **Badges:** small pills: `primary`, `secondary` and Kosmos's colored variants.
- **Panels:** a titled tray (`panel`): the title, a one-line description and an action (such as the Meetings and Questions segmented control) sit on the Muted tray above a white sheet. The activity list, the summary and the Q&A on the session page are panels.
- **Stat cards:** `stat-card`, a Card with an icon in a small Secondary tile, a medium label and a 32px value (`text-display`); the value shows a skeleton while it loads.
- **Session rows:** each row of the activity list is a link over the whole row, with the title, a kind badge (Meeting blue, Question violet) and the start time; rename and delete are ghost icon buttons with a tooltip.
- **Message bubbles:** the user's own lines and questions sit on the right in Primary with Primary Foreground; the other speaker and Whisper's answers sit on the left in Muted. Speaker, time and copy button are 12px Muted Foreground; the copy button shows on hover or focus.
- **Copy buttons:** ghost icon buttons with a "Copy" tooltip that says "Copied" after a copy.
- **Empty and loading:** every list or page that can be empty shows `empty` (an icon tile, a title and one line of help); every one that loads shows `skeleton` blocks in the shape of what is coming, with a screen-reader "Loading..." text.
- **A failed load:** the activity lists and the session page show the `empty` error state: an alert icon, what failed ("Could not load your meetings."), "The Whisper desktop app did not answer." and a "Try again" button. The Could-not-reach-the-desktop screen and personalize show the same state full page (`error-screen`), and the search shows it compact. The activity totals show "—" instead of zeros. A failed next page keeps the items already shown.

## Do's and Don'ts

- Do read every value through Tailwind classes on Kosmos's names or the page tokens in `app/theme.css`.
- Do add a dashboard token to `theme.css` (in Kosmos's naming style) only when no Kosmos name fits, point it at a Kosmos variable when it is a color, and record it here.
- Do check a look in both light and dark: every Kosmos color has a `.dark` value, and a page color that points at a Kosmos variable gets it too.
- Don't redefine a Kosmos name in `theme.css` or `globals.css`, and don't edit the preset copy; `__tests__/theme.test.ts` fails on a redefined name.
- Don't write a hex, `hsl()`, a Tailwind palette class (`text-gray-500`), an arbitrary shadow or a pixel radius in a page or component; `__tests__/theme.test.ts` fails on them. The Kosmos parts in `packages/ui/components` are Kosmos's source and keep its classes (the avatar's `outline-black/10` edge is Kosmos's own).
- Don't add colors outside the tokens above.
- Don't change a Kosmos component's classes; change the token it reads.
- Don't change a token without checking the dashboard screenshots, in light and dark (`.scratch/dashboard-review/screens/run.sh`).
