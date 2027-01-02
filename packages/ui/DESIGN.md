---
version: alpha
name: Whisper (Soft)
description: "A cool gray page and white cards on deep, soft shadows, very round corners and a blue accent. The dashboard is light or dark, by the system or the user's choice, in Inter and Geist Mono. The desktop windows are dark glass over the screen."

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
  muted: "#eef0f3"
  border: "#e8eaee"
  border-dark: "#2a2e37"
  input: "#dfe2e7"
  ring: "#1f6bff"
  ring-dark: "#6ea1ff"
  accent-text: "#0f5ef1"
  accent-text-dark: "#6ea1ff"
  error: "oklch(0.55 0.225 28.5)"
  success: "oklch(0.627 0.17 149.2)"
  warning: "oklch(0.65 0.157 58.3)"
  code-foreground: "#f3f4f6"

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
  dialog: 28px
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

The design file for Whisper's two looks: the dashboard (`whisper_web/`) and the desktop windows (`src/renderer/`). Both are Kosmos UI with the **Soft** preset and its blue accent, from the one shared package `packages/ui` (`@whisper/ui`). The preset is `styles/presets/soft.css`, the last import of `styles/kosmos.css`. The full token list, every shadow included, is in the Kosmos UI repo at `public/r/preset-soft/DESIGN.md`. The hex values here are the light ones unless a `-dark` name says otherwise; the preset writes some in `oklch()`, and the hex is the nearest sRGB color.

The shared parts come first. What only the dashboard decides (its tokens, its trims of the Kosmos components, how its pages read the tokens) is in [Dashboard](#dashboard-whisper_web), and what only the desktop windows decide (their tokens, the glass, the reset and each window's parts) in [Desktop](#desktop-srcrenderer), at the end.

## Overview

A cool gray page and white cards that float on deep, soft shadows under a 16px radius, with pills for tags, segments and the sidebar. Each surface reads as a soft cushion, like a notes app with rounded paper. Nothing competes with the user's own content (transcripts, answers, session summaries). The blue accent is close to the old Whisper blue. Color is rare: the primary button is a blue fill, links and blue text use Accent text (never the fill, `text-primary`), red (`text-destructive`) marks destructive actions and every error message.

Whisper has two faces. The desktop windows float over a live call, always dark, as glass: a tint over a blurred view of the screen behind. The dashboard opens after the call to read sessions and change settings, and follows the system's light or dark setting until the user picks one. Both use the same Kosmos components and the same preset file, so a button looks the same in both.

## Colors

- **Primary (`oklch(0.537 0.232 261.9)` light, `oklch(0.55 0.2 262)` dark).** The accent. Blue. It stays clear of every status color. It fills the one main button per view, switches, checkboxes and your own lines in the transcript; a toggle that is on takes it at 15%, not as a fill. **Accent text** is the same blue (`#0f5ef1`, `#6ea1ff` in dark) for links, blue text and blue icons: the fill as text (`text-primary`) is too dark to read on a dark surface.
- **Neutral (`#f5f6f8` light, `#15171c` dark).** The page. On the desktop the dark page color is the glass tint.
- **Surface (`#ffffff` light, `#1d2027` dark).** Cards and panels, and the secondary fill. Menus and popovers in dark are `#22262e`.
- **On-surface (`#1c1f24` light, `#eceef2` dark).** Text.
- **Secondary (`#5f6670` light, `#a0a7b3` dark).** Quieter text, called Muted Foreground in Kosmos: timestamps, captions, hints, the other speaker's name.
- **Muted (`#eef0f3` light) and Accent (a 6% blue-gray wash).** Quiet fills for wells, hover rows, tab backgrounds and the other speaker's bubbles.
- **Border (`#e8eaee` light, `#2a2e37` dark) and Input (`#dfe2e7` light).** Dividers between rows and field edges. Edges of cards and menus are shadows.
- **Ring (`#1f6bff` light, `#6ea1ff` dark).** The keyboard focus outline.
- **Status.** Error `oklch(0.55 0.225 28.5)` (Kosmos's Destructive: delete confirmations and error text), success `oklch(0.627 0.17 149.2)`, warning `oklch(0.65 0.157 58.3)`. The six tints (gray, blue, green, amber, red, violet), the Scrim behind dialogs and the scrollbar thumb are Kosmos's own values, light and dark. Charts use the fixed Kosmos chart palette.
- **Code (`--muted`) with Code foreground (`--foreground`).** Code blocks in answers and summaries: the Muted surface, as on the desktop, in both modes. Named in `whisper_web/app/theme.css`.

## Typography

Kosmos reads `--font-geist-sans` for text and `font-mono` for code and keyboard keys. Whisper maps them like this:

- **Dashboard:** Inter (Next's font loader), pointed at `--font-geist-sans` in `globals.css`, and Geist Mono for numbers and code. Every page uses a tight letter spacing of -0.03em, set on the body.
- **Desktop:** the system font, and Geist Mono for code.

The Kosmos roles, at Kosmos's sizes:

- **Headlines.** `text-heading` 20px (550) for section titles, `text-title` 16px (550). The 32px `text-display` (500) is only for the empty and error pages and the stat-card value.
- **Body.** `text-body` 14px on 20px lines: transcript lines, AI answers, settings rows. `text-small` is 13px.
- **Labels.** 14px (500) on buttons, tabs and form labels. `text-caption` is 12px for captions, badges and timestamps.

A size class on a part (such as `text-lg` on a card title) replaces its role, and with it the role's weight.

## Layout

- Spacing steps are 4px (Tailwind 4's scale, with quarter steps allowed). A button is 30px tall, a text field 34px, a list row 36px, a card has 16px padding.
- Dashboard: the Kosmos sidebar on the left, a top bar over the content, content in one column. The details are in the Dashboard section.
- Desktop: each window has a fixed size set by the main process. Content keeps 12px from the window edge, and the pill header keeps its height.

## Elevation & Depth

Soft swaps hairlines for deep, diffuse, cool shadows. Dialogs get a larger radius. Titles are lighter (550).

Kosmos draws a part's edge as a faint 1px ring inside its shadow token: `--shadow-control` and `--shadow-field` on secondary buttons, badges, fields and selects; `--shadow-primary` on primary buttons; `--shadow-card` (a ring and two long soft shadows) on cards; `--shadow-popover` on select menus and toasts; `--shadow-modal` on dialogs and the drawer. In dark, each adds a faint light top edge and deeper black shadows. A panel is a Muted tray with `--shadow-inset` holding a Card-colored sheet with `--shadow-card`.

**Glass on the desktop.** Every window is dark (`.dark` on its `html`). The window shell is glass: the dark page color mixed into transparent, with a blur of 20px (saturate 1.4), a 1px white edge at 14% and a soft drop shadow. Every window takes at least 85% of the page color at the default, so its text, gray text included, reads at 4.5:1 or more over a white app behind it. One variable, `--glass-transparency` (0 solid to 100 most see-through), drives it. Everything inside a window (fields, menus, dialogs) is solid Kosmos in dark colors, except secondary buttons, which are the text color at 8% so they follow the glass, and the off switch track, the text color at 30% with the glass edge. Settings and Ask, the two windows with the most to read, take 95% at the default (`data-glass="solid"`). A control focused with the keyboard gets a dark halo under its ring, so the ring shows over a bright app. `packages/ui/styles/glass.css` holds it, and only the desktop loads it.

## Shapes

The radius base is `1rem`. Every step follows from it.

| Step     | Size | Use                                                |
| -------- | ---- | -------------------------------------------------- |
| checkbox | 10px | Checkboxes (`rounded-sm`)                          |
| item     | 12px | Rows inside menus and the sidebar                  |
| segment  | 14px | Segments inside a segmented control (`rounded-md`) |
| control  | 16px | Buttons, text fields, selects, tabs (`rounded-lg`) |
| overlay  | 20px | Menus, toasts, the Ask and Listen windows          |
| card     | 22px | Cards and stat tiles (`rounded-2xl`)               |
| sheet    | 26px | The top of a bottom sheet (`rounded-3xl`)          |
| dialog   | 28px | Dialogs and the drawer                             |
| full     | pill | The desktop header, avatars, radios                |

This preset's own shape rules, which reach Kosmos components by their `data-slot` name:

- Badges (a 20px pill), keyboard keys, segmented controls and sidebar items are pills.
- The current sidebar item is a raised white pill.
- Dialogs take a larger radius than menus.

Page code that used `rounded-md` or `rounded-xl` for small chips gets the larger Soft values.

## Components

Buttons, text fields and tabs keep the Kosmos shape under every preset.

**Dashboard.**

- Sidebar: `app-sidebar`. Search: `command-menu`.
- Activity list: `panel` rows with `badge` for the session type, `empty` and `skeleton` while loading. Stats: `stat-card`.
- Session details: `panel` for the summary, transcript and questions. Your own lines take `primary`. The other speaker's lines take `muted`.
- Personalize: the `settings` block's `SettingsCard`. Login: `auth-forms`' `AuthShell`.

**Desktop windows.**

- Header: a pill of ghost `button`s with `kbd` for shortcuts and `tooltip` on hover. Permission setup: `card` with primary and secondary `button`s.
- Ask: `prompt-composer` for the question, `reasoning` for the model's thinking, `assistant-message` for the answer with Whisper's markdown inside.
- Listen: transcript lines as in the dashboard. The Whisper Preset picker is a `select`, its list rendered inside the window.
- Settings: `tabs`, `switch`, `slider`, `button`. Plan menu: `usage-meter`. Recovery toast: `toast`.

**Motion.** Short and plain, nothing bounces. The Kosmos motion tokens at Soft's values: durations `instant` 120ms, `fast` 180ms, `base` 260ms, `overlay` 320ms, `slow` 380ms, and the easings `power3-out` (cubic-bezier(0.22, 1, 0.36, 1)) and `smooth-in-out` (cubic-bezier(0.7, 0, 0, 1)). Every move turns off when the system asks for reduced motion.

## Do's and Don'ts

- Do use one primary button per view. Every other button is secondary or ghost; a toggle that is on or an upsell is not a primary.
- Do keep the glass on the window shell only, and keep controls inside it solid, except the secondary buttons and the off switch track that `glass.css` makes translucent.
- Do take every color from a token. A literal color fails the theme tests.
- Do check a look in both light and dark: every Kosmos color has a `.dark` value.
- Don't edit `packages/ui/styles/presets/*.css` by hand. Regenerate it from Kosmos.
- Don't redefine a Kosmos name outside the preset; `whisper_web/__tests__/theme.test.ts` fails on a redefined name.
- Don't change a Kosmos component's classes; change the token it reads.
- Don't use "preset" alone in code or docs. Say "Kosmos preset" or "Whisper Preset".
- Don't add borders to cards. Soft draws depth with shadow only.

## Dashboard (`whisper_web`)

The look of the web dashboard: activity, session, personalize, settings and login pages, shown inside the desktop app's header window.

### Tokens

**Kosmos is the one place for Kosmos values.** `whisper_web/app/globals.css` imports `@whisper/ui/styles/kosmos.css`, whose last line imports the preset. Every Kosmos name (`--background`, `--primary`, `--border`, `--radius`, `--shadow-card`, `--text-title`, `--transition-duration-fast`, ...) comes from there, light in `:root` and dark in `.dark`. Components and pages never write a color, radius or shadow value themselves: they use Tailwind classes that read the tokens (`bg-card`, `text-muted-foreground`, `rounded-lg`). To change a look, change the token, then this file in the same change. The preset file is a copy of Kosmos's and is not edited here.

`whisper_web/app/theme.css` holds the dashboard's own tokens, and redefines no Kosmos name. Four are left:

- **Code colors:** `--color-code` and `--color-code-foreground`, the pair above, read by `components/activity/markdown.tsx` (`bg-code`, `text-code-foreground`).
- **Empty radio:** `--color-radio-outline` is Muted Foreground, the outline of an unpicked radio on a Whisper Preset card (`border-radio-outline` on `app/personalize/page.tsx`). The preset draws that circle with a hairline shadow, which can't be seen on a white card.
- **Default focus-ring color:** `--default-ring-color` is Ring at 50%, what a bare `ring-*` class draws (Tailwind 3's behavior; Tailwind 4 would use the text color).

Add a dashboard token to `theme.css` (in Kosmos's naming style) only when no Kosmos name fits. Point it at a Kosmos variable when it is a color, and record it here.

`globals.css` also sets `border-border` on every element and on `::before`, `::after`, `::backdrop` and `::file-selector-button` (Tailwind 4's default border color is `currentcolor`), and a pointer cursor on enabled buttons (Tailwind 3's behavior).

### Light and dark

Light and dark follow the system until the user picks Light or Dark in Settings (Appearance). A small script (`lib/theme-script.ts`), run in `<head>` before the first paint, puts the `.dark` class on `<html>`, and changes it when the system or the choice does, with every transition off for that moment so the colors change together. The choice is a cookie, because the desktop serves the dashboard on a new port each start and a cookie is shared by every port. `globals.css` sets `color-scheme` to match, so scrollbars and form controls follow too. Code in answers uses the Coldark highlighting colors, Cold in light and Dark in dark, which stay readable on Muted.

### Typography

**Inter**, loaded by Next's font loader, is the sans family: `globals.css` points `--font-geist-sans` at it. **Geist Mono** is the mono family (`font-mono`), for numbers and code. Letter spacing is -0.03em on the body.

- **Headings:** 30px page titles and 20px section titles, semibold (600), as Tailwind sizes `text-3xl` and `text-xl`. Settings, personalize and login use the Kosmos header instead: a `text-caption` caption over a `text-title` medium heading.
- **Body:** 14px (`text-sm`), regular, the size of most text on the dashboard.
- **Labels:** 14px medium for buttons, tabs and form labels.
- **Captions:** 12px (`text-xs`) for dates, counts and helper text, in Muted Foreground.

### Layout

Cards (Kosmos) pad 16px with 16px between header and content, and 4px between header lines. Every page but login sits beside the Kosmos sidebar (256px, 48px when collapsed to icons; below 768px it becomes a drawer), under a 48px top bar with the sidebar toggle and a breadcrumb. Pages fill that area with `min-h-full`, not `min-h-screen`. The activity and session pages keep 16px at each side below 640px, 32px above. Related items are grouped in cards, and groups are separated by 16 to 32px. Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` keeps Tailwind 3's behavior, so do not remove those rules.

### Motion

Color changes on buttons and rows use Tailwind's `transition-colors`, 180ms by Soft's default. The sidebar collapses and expands its width over `slow` with `smooth-in-out`, its labels fade over `fast`, and the settings submenu opens like the Kosmos collapsible.

### Components

The dashboard uses only the components it needs, from the shared package (`@whisper/ui/components/<name>`, in `packages/ui/components`), installed from Kosmos with the shadcn CLI or copied from its source, and changed only through tokens: button, card, input, textarea, field, radio-group, meter, badge, avatar, dialog, drawer, select, tabs, toast, empty, panel, segmented-control, skeleton, stat-card, tooltip (plus scroll-area, which dialog, drawer and tabs use), sidebar, command, kbd, dropdown-menu, collapsible and separator (which the sidebar uses), and two trimmed Kosmos blocks: `settings` (only `SettingsCard`, the form card on personalize) and `auth-forms` (only `AuthShell`, the login card).

Trims, because the repo's lint bans effects, manual memo and comments, or because the strict types or the pinned `lucide-react` force it:

- Two copies are trimmed further: stat-card has no delta or sparkline, and segmented-control has no sliding thumb (each item fades its own selected fill in). The doc comments are gone.
- The sidebar has no ⌘B shortcut, no resize handle, no `setCollapsible` effect and no effect that closes a submenu popover when the sidebar leaves icon mode (the popover only shows in icon mode anyway). `collapsible` is a `SidebarProvider` prop, and `SidebarContent` takes only an element as `render` (the function form clashes with Next's `tw` prop under `exactOptionalPropertyTypes`). `Separator` drops `tw` for the same reason.
- The command menu spins `Loader2` (lucide 0.294 has no `LoaderCircle`) and its loading row is an `<output>`.
- `reasoning` (the Ask window's thinking, with its `lib/format`) follows its text with a `ResizeObserver` in a ref callback instead of an effect, its finished announcement is an `<output>`, and its text sits in a `scroll-area`, which fades the edges.

The dashboard's own parts on top of them: `components/layout/app-sidebar` (built from the Kosmos `app-sidebar` block, without the workspace switcher or a user menu) and `components/layout/search-menu` (from the `command-menu` block); and in `components/shared`, `confirm-dialog` and `app-toaster` (with `hooks/use-toast.ts`), next to `loading-screen` (the one full-page spinner, a Muted Foreground `Loader2`), `error-screen`, `run-after`, `load-more-sentinel`, `load-more-failed` and `show-more`.

- **Buttons:** `primary` (alias `default`), `secondary` (alias `outline`), `destructive` (Secondary fill, Destructive text), `ghost`, `link`. Height 30px (`sm` 24px, `lg` 36px), medium 14px text. Hover moves primary to Primary hover and secondary to Muted. Focus shows a 2px Ring outline. A Button with `href` renders a link.
- **Cards:** Card color, `--shadow-card`, `rounded-2xl`; 16px inner padding.
- **Inputs and selects:** Secondary fill, `--shadow-field`, `rounded-lg`, 34px high.
- **Dialogs and the drawer:** Popover color, `--shadow-modal`, Scrim behind, 28px corners. The drawer docks to the right (`swipeDirection="right"`), 8px from the window edges.
- **Sidebar:** the Whisper mark on a Sidebar Primary tile, a Search… button with its ⌘K keys, My Activity, Personalize and a Settings submenu (its tabs, plus Login when signed out), and the account at the bottom (initial, name and email, or only the email when the account has no name), which opens settings, or login when signed out. The toggle in the top bar collapses it to icons, each with a tooltip.
- **Search:** the Kosmos command dialog: a search field, the results as rows (kind icon, title, start time, kind badge; below 640px without the start time, so the title keeps its room), and a footer with the `#` and `?` keys, the active one in Primary. Arrow keys move through the rows and Enter opens one; Esc closes.
- **Toasts:** bottom right, one at a time, closing after 5 seconds; an `error` toast shows an error icon. They sit in a `z-60` layer (`components/shared/app-toaster.tsx`), so a toast fired from the drawer or a dialog shows above it.
- **Badges:** small pills: `primary`, `secondary` and Kosmos's colored variants.
- **Panels:** a titled tray (`panel`): the title, a one-line description and an action (such as the Meetings and Questions segmented control) sit on the Muted tray above a white sheet. The activity list, the summary and the Q&A on the session page are panels.
- **Stat cards:** `stat-card`, a Card with an icon in a small Secondary tile, a medium label and a 32px value (`text-display`); the value shows a skeleton while it loads.
- **Session rows:** each row of the activity list is a link over the whole row, with the title (up to two lines, the full title in its tooltip), a kind badge (Meeting blue, Question violet) and the start time ("Jan 15, 2026, 3:04 PM", on its own line when the row is too narrow); rename and delete are ghost icon buttons with a tooltip.
- **Message bubbles:** the user's own lines and questions sit on the right in Primary with Primary Foreground; the other speaker and Whisper's answers sit on the left in Muted. Speaker, time and copy button are 12px Muted Foreground; the copy button shows on hover or focus.
- **Long sessions:** the transcript opens on its first 50 lines and the questions on their first 20, in the drawer and in the Q&A panel; the rest follows as the end comes into view, or with a ghost "Show more questions (996 left)" button. Lines that hold only noise are left out, and a question with no answer, or a blank one, says "No answer".
- **Answers and summaries:** Markdown with GitHub tables, task lists and strikethrough (`components/activity/markdown.tsx`). Wide tables and long code lines scroll inside their own box. A picture shows as a link to it, raw HTML as text, and math and Mermaid as their source, because the dashboard has no renderer for them. Text follows the direction of its own first letters, so an Arabic answer reads right to left; code stays left to right.
- **Copy buttons:** ghost icon buttons with a "Copy" tooltip that says "Copied" after a copy.
- **Empty and loading:** every list or page that can be empty shows `empty` (an icon tile, a title and one line of help); every one that loads shows `skeleton` blocks in the shape of what is coming, with a screen-reader "Loading..." text.
- **A failed load:** the activity lists and the session page show the `empty` error state: an alert icon, what failed ("Could not load your meetings."), "The Whisper desktop app did not answer." and a "Try again" button. The Could-not-reach-the-desktop screen and personalize show the same state full page (`error-screen`), and the search shows it compact. The activity totals show "—" instead of zeros. A failed next page keeps the items already shown and puts "Could not load more meetings." and a "Try again" button under them; it does not ask again by itself.

### Do's and Don'ts

- Do read every value through Tailwind classes on Kosmos's names.
- Don't write a hex, `hsl()`, a Tailwind palette class (`text-gray-500`), an arbitrary shadow or a pixel radius in a page or component; `whisper_web/__tests__/theme.test.ts` fails on them. The Kosmos parts in `packages/ui/components` are Kosmos's source and keep its classes (the avatar's `outline-black/10` edge is Kosmos's own).
- Don't redefine a Kosmos name in `theme.css` or `globals.css`, and don't edit the preset copy.
- Don't add colors outside the tokens above.
- Don't change a token without checking the dashboard screenshots, in light and dark (`.scratch/dashboard-review/screens/run.sh`).

## Desktop (`src/renderer`)

The look of the Electron windows: the header bar, Ask, Listen (transcript and summary), Settings, the Plan menu, the Screenshot view, the permission setup and the recovery toast. One dark look, no light mode: every window's `<html>` carries `.dark`.

### Tokens

**Kosmos owns every name it has.** The windows load `@whisper/ui/styles/kosmos.css` through `src/renderer/styles/tailwind.css`, so `--background`, `--foreground`, `--border`, `--radius-lg`, `--text-body`, the durations and the default transition hold Soft's dark values. `src/renderer/styles/theme.css` holds only Whisper's own values, the few Kosmos has no name for, in Kosmos's naming style; two of its names win over Kosmos's on purpose: `--font-sans` (the system font) and `--font-mono` (Geist Mono). `styles/theme-reset.css` clears Tailwind's own namespaces before Kosmos loads, and `tailwind.css` names every theme token for Tailwind (`border-white-a15`, `rounded-window`, `font-mono`). Components never write a value themselves. To change a look, change the theme file, then this section in the same change; `tests/unit/renderer/theme.test.ts` checks that this section records every token.

**The base styles.** The header, Settings, the Plan menu, Screenshot and the recovery toast import Tailwind's preflight in their own `.css` (border-box, no margins, bare buttons and headings). Ask and Listen do not: they set only `margin`, `padding` and a border-box `#root` in their own `.css`, and Kosmos's parts there are drawn content-box with the browser's own button padding. Preflight there would move them (the copy icon, the preset menu's rows, the empty summary), so a shared preflight in `tailwind.css` waits for the owner to approve those screenshots. Beyond that, a window's `.css` keeps only its page styles (`html`, `body`, `#root`) and its animations.

| Token                    | Value                                                                                                                 | Used for                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `--white-a15`            | `rgba(255, 255, 255, 0.15)`                                                                                           | the header's Listen button ring       |
| `--toggle-on`            | `color-mix(in oklab, var(--primary) 35%, transparent)`                                                                | the fill of Ask's Use Screen while on |
| `--toggle-on-hover`      | `color-mix(in oklab, var(--primary) 45%, transparent)`                                                                | the same fill under the pointer       |
| `--toggle-on-foreground` | `color-mix(in oklab, var(--accent-text) 50%, var(--foreground))`                                                      | its text and icon                     |
| `--radius-window`        | `7px`                                                                                                                 | the Plan and Screenshot window root   |
| `--font-sans`            | `system-ui, -apple-system, sans-serif`                                                                                | every window                          |
| `--font-mono`            | `"Geist Mono Variable", ui-monospace, monospace`                                                                      | code and inline code in Ask's answers |
| `--font-system`          | `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen-Sans, Ubuntu, Cantarell, 'Helvetica Neue', sans-serif` | the page font of Plan and Screenshot  |

Text takes Kosmos's sizes (`--text-caption`, `--text-small`, `--text-body`); Geist Mono is bundled from `@fontsource-variable/geist-mono`. Spacing is Tailwind's 4px scale (any quarter step allowed), so spacing, weights and line heights are not tokens. Windows are small and dense: 8 to 16px of padding, 4 to 12px gaps; each is its own Electron window, sized by main.

### Glass

The window shells draw one glass, from `packages/ui/styles/glass.css`, imported by `tailwind.css` after Kosmos. A shell opts in with `data-glass` (every window: the header, Ask, Listen, Settings, the Plan menu, the recovery toast, Screenshot). The rules are unlayered, so they win over a utility on the same element. Electron's `backdrop-filter` blurs only what the page itself draws, not the desktop behind the window.

| Variable                | Value                                              | Used for                                                              |
| ----------------------- | -------------------------------------------------- | --------------------------------------------------------------------- |
| `--glass-transparency`  | `55`                                               | the one input: 0 (solid) to 100 (most see-through), from Settings     |
| `--glass-opacity`       | `calc(100% - var(--glass-transparency) * 3% / 11)` | 85% at the default, 100% at 0, about 73% at 100                       |
| `--glass-solid-opacity` | `calc(100% - var(--glass-transparency) * 1% / 11)` | for `data-glass="solid"` (Settings, Ask): 95% at the default          |
| `--glass-blur`          | `blur(20px) saturate(1.4)`                         | every shell, at every transparency                                    |
| `--glass-edge`          | `rgb(255 255 255 / 0.14)`                          | the 1px border of every shell (a real border, so layouts do not move) |
| `--glass-shadow`        | `0 20px 50px rgb(0 0 0 / 0.45)`                    | every shell                                                           |

The fill is `color-mix(in oklab, var(--background) var(--glass-opacity), transparent)`, so it follows the preset's page color. The Transparency slider in Settings (0 to 100, step 5) saves the value in main, and `mountWindow` (`shared/glass-transparency.ts`) sets `--glass-transparency` on each window's `<html>` from it, at start and on every `settings:transparency-changed`; nothing else changes. Inside a window, raised things use Kosmos's surfaces (`Card`, `--muted`) and its `--border` edge.

### Shapes

The header bar and its buttons are full pills (`rounded-full`). Ask, Listen, Settings, the Plan menu, the recovery toast and Screenshot take Kosmos's `rounded-2xl`, the permission setup `rounded-3xl`; controls take Kosmos's radii. `--radius-window` is Whisper's own.

### Focus

A focus ring shows only while the person moves with the keyboard. `shared/keyboard-focus.ts` sets `data-keyboard-focus` on `<html>` for Tab, the arrow keys, Home and End, and clears it on a click and when the window loses focus; `styles/focus.css` hides the ring without it. `:focus-visible` alone is not enough: it also matches focus set by code, so a window opened with a shortcut would show a ring. The ring is the text color at 60%, and follows the control's own shape. The Ask question box never shows one.

### Motion

Main fades the popovers (Settings, the Plan menu, Screenshot) in and out over 150ms (`src/main/window/window-manager.ts`), and slides Ask and Listen into place. When the header moves to another display, its panels slide with it. A window that is fading out lets clicks through. A slide given a new target bends to it from where it is, and with reduced motion it lands at once. The recovery toast slides and fades with a CSS transition, so closing it halfway turns it around; keyframes are only for loops and one-time entrances.

What the user reads or repeats all day appears at once: transcript lines, their own question, and the dashboard's data have no entrance. Claude's answer is the exception, because it is new text the person is waiting for: while it is written, each word fades in once over `duration-base`, opacity only, so nothing moves under the eye; an answer that is already finished, as in a reopened chat, is there at once. Scrolling to a new question may glide. Icon swaps, switches, tab indicators and folds finish within `duration-base`, tooltips within `duration-fast`. A loading skeleton shows only after 300ms, so a quick load never flashes one.

A bare `transition` class takes Soft's default: 180ms with `--ease-power3-out`. Kosmos components use Kosmos's durations. Loops (spinners, pulses, the audio wave) have their own durations; animation delays (the header's sound bars) stay in the component as choreography, like spacing. Playwright's screenshots stop animations.

| Token                         | Value         | Used for                                             |
| ----------------------------- | ------------- | ---------------------------------------------------- |
| `--animation-duration-spin`   | `1s`          | spinners (loop, `animate-spin`)                      |
| `--animation-duration-wave`   | `1.2s`        | the Listen audio wave (loop)                         |
| `--animation-duration-bounce` | `1.4s`        | the sign-in bar's waiting dots (loop)                |
| `--animation-duration-pulse`  | `2s`          | the loading pulse and reduced-motion fallback (loop) |
| `--animation-duration-ripple` | `2.5s`        | ripple rings (loop)                                  |
| `--ease-css-out`              | `ease-out`    | the CSS keyword `ease-out`: the ripple rings         |
| `--ease-css-in-out`           | `ease-in-out` | the CSS keyword `ease-in-out`: loops                 |
| `--ease-linear`               | `linear`      | spinners                                             |

### Components

- **Header bar:** a glass pill holding Kosmos `Button`s: the plan as a small secondary with Accent text (the send button stays the one blue fill), Listen and Done as small secondaries, the rest ghost, all round; shortcuts as Kosmos `Kbd` keycaps. The Move handle and the sign-in's Reset login sit in their own round glass. Hover hints stay native `title`s: the 50px window cannot draw a Kosmos `Tooltip` outside itself. Whisper's own icons live in `header/header-icons.tsx`, with the Whisper logo.
- **Ask:** glass: `button`s in the header (past chats and "New chat" at its start, copy and close at its end), the question in `assistant-message`'s user bubble, the model's thinking in Kosmos `reasoning` under it (open and following the text while the model thinks, folded to one muted line once the answer's text starts: "Thought for 12s", the time spent inside its thinking blocks without the web searches between them, or "Thought for a moment" when under a second or unknown, as when the answer was stopped mid-thought, opened again by a click; plain text, scrolling inside past 16rem with its edges faded where more text waits, kept only for the open chat), the answer in `assistant-message` with no author row (`author={null}`, Whisper's one addition to that component: the window is Whisper's, so the name and avatar say nothing) around the shared markdown component (`src/renderer/shared/markdown`, styled in `ask/ask.css` from Kosmos tokens: the look of Kosmos `markdown`; code blocks on `--muted` in `--font-mono`, colored by Shiki once the language has loaded, with the language's name and a copy `button` in a bar above the code; while the answer is typed, half-written marks are held back; the words come at an even pace whatever the network sends, faster the more text waits, and each fades in; with reduced motion they appear at once behind a text cursor), what Claude searched and read as one muted line at the place in the answer where it happened (`ask/steps-row.tsx`, on Kosmos `collapsible`: "Searching the web…" in `shimmer` while it runs, then "Searched the web and read 2 pages", with "1 step didn’t work" and the error icon beside it when one failed; a click opens the list, each step with its icon and its words, closed again in a new answer), asking again (`ask/question-editor.tsx`: a pencil `button` beside the copy one on each sent question swaps the bubble for a `textarea` with Cancel and Send, and says "Sending this removes the messages below it." when there are any; Enter sends, Escape cancels and puts the focus back on the pencil; the last answer has a "Retry" `button` after its copy one, and so does the line of a last question that failed or was stopped), a round "Go to the latest message" `button` above the question box once the chat is scrolled 96px or more from its end (`ask/to-latest-button.tsx`; new text keeps the chat at its end until the person scrolls up, even by a pixel, and again once they are back at the end or press the button; in a chat taller than the window, a new question glides to the top with room under it for the answer, so the text stays still until it fills the window), the question box in `prompt-composer`, always there so a follow-up has a place, laid flat on the glass (no box of its own and no focus ring, the caret is enough; a `--border` hairline above it once the chat has turns), its footer holding the model `dropdown-menu` (a ghost `button` reading model then effort, "Sonnet 5.6 Medium"; the menu lists the models as radio items with their descriptions and a gray "Pro" `badge` on a locked one, then an Effort submenu with "Recommended" and an amber "Uses far more Credits" `badge`; in a running chat the effort can change at any time, from the next question on, and a line in the menu says that the chat goes on with the model chosen; it opens over the chat when there is room above its button, else below the glass, where the window grows by transparent room while it is open, so the glass keeps its size, and it scrolls when neither side has room for all of it; when the models cannot load, a ghost "Model unavailable" `button` that loads them again), Use Screen (a ghost `button`, on the see-through blue of `--toggle-on` with a screen icon while on, muted with a crossed-out screen while off, so the state never rests on color alone) and, once a chat is open, the Context ring: Ask's own `ask/context-ring.tsx`, drawn like Kosmos `usage-meter`'s ring, in `--muted-foreground`, `--warning` from 80%, in an `item` icon `button` (no press scale, and a click changes nothing: the `tooltip` stays open and the cursor stays in the input) whose `tooltip` opens after 100ms and reads "Chat memory 12% full", then the tokens used and what happens when it fills), errors in `alert`. The header button and the shortcut show and hide the window; the X and Escape hide it (Escape stops a running answer first). Hiding keeps the chat; "New chat" and opening another chat leave it, choosing another model does not, and every chat waits in the sidebar.
- **Ask, past chats:** a sidebar at the start of the glass, closed until the person opens it from the header's first `button` and then left as it is while the app runs; its width wipes open in 380ms and closed in 260ms on `ease-power3-out`, with the title beside it and an empty chat's height moving on the same clock (`ask/chats-motion.ts`), turning round from where it is when clicked midway; with reduced motion it only fades in, and closes at once; changing chat has no motion. The past chats and "New chat" `button`s (`ask/chats-controls.tsx`) sit above the sidebar and never move or leave, open or closed: closed, "New chat" is its icon alone with the words in its `title`; open, the words show beside it. Under them come a search `input` and the chats, under Today, Yesterday and Earlier, newest activity first. A row is one line, cut with "…" and whole in its `title`; the title Claude writes fades in over the first words of the question, a title the person typed is there at once; the open chat carries `--accent` and `aria-current`. Its "⋯" `button` has its room kept and shows on hover, on focus, on the open chat and while its `dropdown-menu` (Rename, Delete) is open. All rows share one menu, so a thousand rows stay light. Rename turns the title into an `input` in place: Enter or leaving it saves, Escape or nothing typed keeps the old title. Delete asks first, in Ask's own small dialog inside the glass (`ask/delete-chat-dialog.tsx`), since the window is no larger than the glass; the page behind it is `inert`. One Tab stop for the list: the arrow keys, Home and End move in it, down from the search enters it. Under 640px of page width (the window zoomed in) the sidebar lies over the chat on `--popover`. When the list cannot load, a line in `text-destructive` says so with a "Try again" button under it, and the line goes away once a load works. A title takes its own direction (`dir="auto"`), so an Arabic or Hebrew one is cut at its end, not at its start.
- **Listen:** glass: the preset picker is a `select` ("Analysis preset"), the bar's toggle and copy are `button`s; the transcript puts "me" in `--primary` bubbles on the right and "them" in `--secondary` bubbles on the left; the summary's lines are `--text-small`, its actions `item` buttons; the Reply sits above the summary's title as plain text, not a button: a small `--muted-foreground` "Reply" label over the `--text-small` sentence, behind a 2px `--primary` start rule (the Pills' rule is `--foreground` at 20%); a footer under a `--border` hairline holds the Listen model, in the same menu as Ask's (`shared/ai-picker.tsx`); errors in `alert`.
- **Settings:** a glass panel, 340px wide, with two `Tabs` drawn as one full-width pill. **General** holds what people change often: the Stealth Mode and Send error reports `Switch` rows, the Transparency `Slider`, four icon `Button`s that move the windows (left, up, down, right), the displays as `Button`s with a blue "Current" `Badge` when there is more than one, and the shortcuts as `Kbd` keycaps. **Account** holds the email and plan beside an `avatar` with the email's first letter, the links, the version beside the Whisper mark, and Quit. Whisper's Stealth icon stays on its row. Both tabs keep the height of the taller one, so the window does not resize between them; it takes its content's height, up to the screen's, then scrolls. It holds no model choice: each model is picked where it is used.
- **Plan menu:** a glass panel: the Credits `Meter` (amber from 80%, red when empty) and small `Button`s for Upgrade and Buy Credits, which show only a spinner, at the same size, until the browser has the link.
- **Screenshot view:** a glass panel; the image sits inside with Kosmos's `rounded-md` and `shadow-card`.
- **Permission setup:** a glass panel with the Whisper logo; each permission is a Kosmos `Card` with a `StatusIcon` (not asked, requesting, granted, denied) and a secondary `Button`; the commands are one `Card` of `Kbd` rows; Back and Next/Continue are large secondary and primary buttons; the close × has a Kosmos `Tooltip`. Each step's parts rise in one after the other (`animate-step-enter`, 0, 50 and 90ms); with reduced motion they only fade.
- **Recovery toast:** a glass panel in Kosmos's toast layout: a pulsing `bg-warning` dot, the title and subtitle, a ghost × `Button`, and small Resume (secondary, only a spinner at the same size while it resumes) and Finalize (ghost) `Button`s.

### Do's and Don'ts

- Do read every value from Kosmos's names or from `src/renderer/styles/theme.css` with `var(--name)`.
- Do give a window's outer shell `data-glass`, and no background, border, shadow or blur of its own.
- Do add a theme token (in Kosmos's naming style) only when no Kosmos name fits, in `theme.css`, `tailwind.css` and this section in the same change.
- Do build a window from Kosmos components where one fits, added with the shadcn CLI into `packages/ui` (`packages/ui/components.json`; the registry is the local Kosmos checkout, served at `http://localhost:3000/r/{name}.json` by `pnpm dev` in `kosmos/kosmos-ui`, or by any static server on `public/r` after `pnpm registry:build`). A look Kosmos cannot give through values is the window's own component, in the window's folder, styled from the same tokens.
- Don't write a hex, `rgb()`, `rgba()`, shadow, radius, font size or duration in a component's CSS, nor in a Tailwind class (`bg-[#111]`, `rounded-[10px]`, `text-[13px]`, `duration-300`). SVG attributes such as `stroke="white"` and colors inside a `url(data:...)` image cannot read variables, so they stay.
- Don't write a reset by hand: a window takes Tailwind's preflight, or keeps its own base as Ask and Listen do.
- Don't change a theme value without checking the window screenshots.
