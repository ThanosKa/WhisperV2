---
version: alpha
name: Whisper (Soft)
description: "A cool gray page and white cards on deep, soft shadows, very round corners and a blue accent. The dashboard follows the system's light or dark setting, in Inter and Geist Mono. The desktop windows are dark glass over the screen."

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
  code: "#111827"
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

The shared parts come first. What only the dashboard decides (its tokens, its trims of the Kosmos components, how its pages read the tokens) is in [Dashboard](#dashboard-whisper_web) at the end. The desktop windows keep their own tokens, glass and per-window rules in `src/renderer/DESIGN.md`.

## Overview

A cool gray page and white cards that float on deep, soft shadows under a 16px radius, with pills for tags, segments and the sidebar. Each surface reads as a soft cushion, like a notes app with rounded paper. Nothing competes with the user's own content (transcripts, answers, session summaries). The blue accent is close to the old Whisper blue. Color is rare: the primary button and links are blue, and red marks destructive actions.

Whisper has two faces. The desktop windows float over a live call, always dark, as glass: a tint over a blurred view of the screen behind. The dashboard opens after the call to read sessions and change settings, and follows the system's light or dark setting. Both use the same Kosmos components and the same preset file, so a button looks the same in both.

## Colors

- **Primary (`oklch(0.537 0.232 261.9)` light, `oklch(0.55 0.2 262)` dark).** The accent. Blue. It stays clear of every status color. It fills the one main button per view, switches, checkboxes, active states and your own lines in the transcript. **Accent text** is the same blue (`#0f5ef1`, `#6ea1ff` in dark) for links.
- **Neutral (`#f5f6f8` light, `#15171c` dark).** The page. On the desktop the dark page color is the glass tint.
- **Surface (`#ffffff` light, `#1d2027` dark).** Cards and panels, and the secondary fill. Menus and popovers in dark are `#22262e`.
- **On-surface (`#1c1f24` light, `#eceef2` dark).** Text.
- **Secondary (`#5f6670` light, `#a0a7b3` dark).** Quieter text, called Muted Foreground in Kosmos: timestamps, captions, hints, the other speaker's name.
- **Muted (`#eef0f3` light) and Accent (a 6% blue-gray wash).** Quiet fills for wells, hover rows, tab backgrounds and the other speaker's bubbles.
- **Border (`#e8eaee` light, `#2a2e37` dark) and Input (`#dfe2e7` light).** Dividers between rows and field edges. Edges of cards and menus are shadows.
- **Ring (`#1f6bff` light, `#6ea1ff` dark).** The keyboard focus outline.
- **Status.** Error `oklch(0.55 0.225 28.5)` (Kosmos's Destructive: delete confirmations and error text), success `oklch(0.627 0.17 149.2)`, warning `oklch(0.65 0.157 58.3)`. The six tints (gray, blue, green, amber, red, violet), the Scrim behind dialogs and the scrollbar thumb are Kosmos's own values, light and dark. Charts use the fixed Kosmos chart palette.
- **Code (`#111827`) with Code foreground (`#f3f4f6`).** Code blocks in answers and summaries, dark in both modes. The one pair of colors Whisper adds to Kosmos, in `whisper_web/app/theme.css`.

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

**Glass on the desktop.** Every window is dark (`.dark` on its `html`). The window shell is glass: the dark page color mixed into transparent, with a blur of 20px (saturate 1.4), a 1px white edge at 40% and a soft drop shadow. The header, Ask, Listen and Screenshot use the shell level (55% of the page color at the default), and Settings, the Plan menu and the recovery toast the solid level (85%), so their text reads over any call. One variable, `--glass-transparency` (0 solid to 100 most see-through), drives both levels. Everything inside a window (buttons, fields, menus, dialogs) is solid Kosmos in dark colors. `packages/ui/styles/glass.css` holds the two levels, and only the desktop loads it.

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
- Ask: `prompt-composer` for the question, `assistant-message` for the answer with Whisper's markdown inside.
- Listen: transcript lines as in the dashboard. The Whisper Preset picker is a `select`, its list rendered inside the window.
- Settings: `switch`, `radio-group` for the AI choice, `button`. Plan menu: `usage-meter`. Recovery toast: `toast`.

**Motion.** Short and plain, nothing bounces. The Kosmos motion tokens at Soft's values: durations `instant` 120ms, `fast` 180ms, `base` 260ms, `overlay` 320ms, `slow` 380ms, and the easings `power3-out` (cubic-bezier(0.22, 1, 0.36, 1)) and `smooth-in-out` (cubic-bezier(0.7, 0, 0, 1)). Every move turns off when the system asks for reduced motion.

## Do's and Don'ts

- Do use one primary button per view. Every other button is secondary or ghost.
- Do keep the glass on the window shell only, and keep controls inside it solid.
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

`whisper_web/app/theme.css` holds the dashboard's own tokens, and redefines no Kosmos name. Three are left:

- **Code colors:** `--color-code` and `--color-code-foreground`, the pair above, read by `components/activity/markdown.tsx` (`bg-code`, `text-code-foreground`).
- **Default focus-ring color:** `--default-ring-color` is Ring at 50%, what a bare `ring-*` class draws (Tailwind 3's behavior; Tailwind 4 would use the text color).

Add a dashboard token to `theme.css` (in Kosmos's naming style) only when no Kosmos name fits. Point it at a Kosmos variable when it is a color, and record it here.

`globals.css` also sets `border-border` on every element and on `::before`, `::after`, `::backdrop` and `::file-selector-button` (Tailwind 4's default border color is `currentcolor`), and a pointer cursor on enabled buttons (Tailwind 3's behavior).

### Light and dark

Light and dark follow the system. A small script in `app/layout.tsx`, run before the first paint, puts the `.dark` class on `<html>` when `prefers-color-scheme` is dark, and changes it when the system does. `globals.css` sets `color-scheme` to match, so scrollbars and form controls follow too. There is no switch in the dashboard.

### Typography

**Inter**, loaded by Next's font loader, is the sans family: `globals.css` points `--font-geist-sans` at it. **Geist Mono** is the mono family (`font-mono`), for numbers and code. Letter spacing is -0.03em on the body.

- **Headings:** 30px page titles and 20px section titles, semibold (600), as Tailwind sizes `text-3xl` and `text-xl`. Settings, personalize and login use the Kosmos header instead: a `text-caption` caption over a `text-title` medium heading.
- **Body:** 14px (`text-sm`), regular, the size of most text on the dashboard.
- **Labels:** 14px medium for buttons, tabs and form labels.
- **Captions:** 12px (`text-xs`) for dates, counts and helper text, in Muted Foreground.

### Layout

Cards (Kosmos) pad 16px with 16px between header and content, and 4px between header lines. Every page but login sits beside the Kosmos sidebar (256px, 48px when collapsed to icons; below 768px it becomes a drawer), under a 48px top bar with the sidebar toggle and a breadcrumb. Pages fill that area with `min-h-full`, not `min-h-screen`. Related items are grouped in cards, and groups are separated by 16 to 32px. Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` keeps Tailwind 3's behavior, so do not remove those rules.

### Motion

Color changes on buttons and rows use Tailwind's `transition-colors`, 180ms by Soft's default. The sidebar collapses and expands its width over `slow` with `smooth-in-out`, its labels fade over `fast`, and the settings submenu opens like the Kosmos collapsible.

### Components

The dashboard uses only the components it needs, from the shared package (`@whisper/ui/components/<name>`, in `packages/ui/components`), installed from Kosmos with the shadcn CLI or copied from its source, and changed only through tokens: button, card, input, textarea, field, radio-group, meter, badge, avatar, dialog, drawer, select, tabs, toast, empty, panel, segmented-control, skeleton, stat-card, tooltip (plus scroll-area, which dialog, drawer and tabs use), sidebar, command, kbd, dropdown-menu, collapsible and separator (which the sidebar uses), and two trimmed Kosmos blocks: `settings` (only `SettingsCard`, the form card on personalize) and `auth-forms` (only `AuthShell`, the login card).

Trims, because the repo's lint bans effects, manual memo and comments, or because the strict types or the pinned `lucide-react` force it:

- Two copies are trimmed further: stat-card has no delta or sparkline, and segmented-control has no sliding thumb (each item fades its own selected fill in). The doc comments are gone.
- The sidebar has no ⌘B shortcut, no resize handle, no `setCollapsible` effect and no effect that closes a submenu popover when the sidebar leaves icon mode (the popover only shows in icon mode anyway). `collapsible` is a `SidebarProvider` prop, and `SidebarContent` takes only an element as `render` (the function form clashes with Next's `tw` prop under `exactOptionalPropertyTypes`). `Separator` drops `tw` for the same reason.
- The command menu spins `Loader2` (lucide 0.294 has no `LoaderCircle`) and its loading row is an `<output>`.

The dashboard's own parts on top of them: `components/layout/app-sidebar` (built from the Kosmos `app-sidebar` block, without the workspace switcher or a user menu) and `components/layout/search-menu` (from the `command-menu` block); and in `components/shared`, `confirm-dialog` and `app-toaster` (with `hooks/use-toast.ts`), next to `loading-screen` (the one full-page spinner, a Muted Foreground `Loader2`), `error-screen`, `run-after` and `load-more-sentinel`.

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

### Do's and Don'ts

- Do read every value through Tailwind classes on Kosmos's names.
- Don't write a hex, `hsl()`, a Tailwind palette class (`text-gray-500`), an arbitrary shadow or a pixel radius in a page or component; `whisper_web/__tests__/theme.test.ts` fails on them. The Kosmos parts in `packages/ui/components` are Kosmos's source and keep its classes (the avatar's `outline-black/10` edge is Kosmos's own).
- Don't redefine a Kosmos name in `theme.css` or `globals.css`, and don't edit the preset copy.
- Don't add colors outside the tokens above.
- Don't change a token without checking the dashboard screenshots, in light and dark (`.scratch/dashboard-review/screens/run.sh`).
