# 14: The dashboard on Kosmos components

**What to build:** the dashboard's 15 components come from Kosmos, Radix leaves its dependencies, and every page looks and works as today. Follows [the spec](../spec.md), "The dashboard".

**Blocked by:** 04, 05

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Kosmos is Base UI, not Radix: focus, portals and animations differ, and the pixel diff must still match.

- [ ] Each of the 15 components is installed from the local Kosmos checkout with the shadcn CLI (`card` and `sheet` from ticket 05's branch); the confirm dialog, input dialog and toaster wrappers are rebuilt on the Kosmos parts
- [ ] Every `@radix-ui/*` package leaves the dashboard's dependencies
- [ ] Values come only from ticket 04's theme file
- [ ] The dashboard page tests pass; a behaviour change found there is fixed, not the test
- [ ] The screenshot script and pixel diff run against the current images. A difference is fixed in the theme file; one that values cannot fix is recorded with its diff image for the owner
- [ ] No Electron tests needed (dashboard only)
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- 2026-11-29, owner: Kosmos `sheet` was dropped (Kosmos already had `drawer`). The transcript sidebar uses Kosmos `drawer` with `swipeDirection="right"`; `sheet` is not installed. `card` came from the local Kosmos branch (now `feature/card`, not pushed).
- Installed with `npx shadcn add` from the local Kosmos registry (`pnpm registry:build`, then `public/r` served on localhost so `@kosmos/*` dependencies resolve): alert, avatar, badge, button, card, dialog, drawer, input, select, separator, tabs, toast, plus scroll-area and `lib/cn.ts`. `components.json` is back as it was. The CLI also wrote `@kosmos/tokens` into `globals.css` and raised lucide-react to 1.x; both were reverted, so values stay in `app/theme.css` and lucide stays on 0.294 (pnpm-workspace.yaml). The CLI put card's notice at `whisper_web/LICENSE-SHADCN-UI`.
- Edits to the Kosmos source, none to styles (worth taking back into Kosmos): alert and toast import lucide 0.294's names (`AlertCircle as CircleAlert`, ...); button, select, separator and scroll-area get type fixes for the dashboard's `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`.
- Every `@radix-ui/*` package left `whisper_web/package.json` and the lockfile; `@base-ui/react` and `cn` came in.
- Wrappers: `hooks/use-toast.ts` keeps `toast({ title, description?, variant? })` on Kosmos's toast manager (`destructive` = error toast); `Toaster` is Kosmos's with one toast at a time and 5 s, as before. Confirm dialog drops its own Escape handler (Base UI closes on Escape). Input dialog focuses its field with `initialFocus` and calls `onCancel` on Escape. Search popup content sits in `DialogBody` (Kosmos's dialog has no padding of its own).
- Page changes from API differences: Badge `default` is `primary`; a Badge takes its text as one string (Kosmos wraps each string child, which split "1 transcripts", found by the page test and fixed in the page); the speaker Select gets `items` so it shows "All speakers" and maps a null value to `all`; the sidebar tabs use `data-active` and Kosmos's indicator for the underline; the avatar fill `#aa47bd`, written inline by the old avatar, is now `--color-avatar-fallback` in the theme. `button.test.tsx` tested `asChild`, which Kosmos's Button does not have; it now tests `href`.
- Theme (`app/theme.css`) adds the Kosmos tokens the parts read: shadows (old shadcn border as a 1px ring plus Tailwind's shadow-xs/sm/md/lg), type roles at the old text-xs/sm/lg sizes with no letter spacing, scrim (black 80%), primary-hover (primary 90%), and Kosmos's own success, warning, six tints, scrollbar thumb, durations and easings. `whisper_web/DESIGN.md` updated to match.
- New tests (TDD, at the page seams): a toast after a rename, the speaker filter in the drawer, Escape on the delete question, focus in the search box, and a theme test that every Kosmos token in `components/ui` is defined. Dashboard: 11 files, 75 tests pass. Root `pnpm test`: 47 files, 489 tests pass (the first run had one file-load failure in `tests/unit/auth/auth.test.ts`; two reruns clean). `pnpm type-check` pass, `pnpm run build:all` builds. Lint skipped. Electron suite not run.
- Screenshots and pixel diff (headless) against `after`, differing / visible px: 01-home 54836 / 30838, 02-login 2616 / 2339, 03-activity 65608 / 28162, 04-activity-details 3464 / 2338, 05-personalize 54836 / 30838, 06-settings 65932 / 33751, 07-billing 179715 / 76902, 08-privacy 89168 / 23952, 09-help 2616 / 2339, 10-download 2621 / 2339. Far above the run-to-run noise of ticket 04.
- **For the owner, differences values cannot fix** (the Kosmos parts' own classes; images in `../assets/dashboard-ticket14-diff-*.png`, the new pages in `dashboard-ticket14-after-*.png`):
  - Cards: 16px padding and gaps instead of 24px, `rounded-2xl` (16px) instead of 12px, and the edge is a ring 1px outside instead of a border inside. A card title sized by the page (`text-lg`, `text-xl`) loses its semibold weight and `leading-none`.
  - Buttons: 30px high (sm 24px) instead of 36px (sm 32px), 8px corners instead of 6px, a 1px transparent border, smaller gap and icon. `outline` now has the Secondary fill (#f5f5f5) instead of white; `destructive` is a Secondary fill with red text instead of a red fill. Size `sm` text is 14px, not 12px: `text-small` also sets card, dialog and alert descriptions, which were 14px; 12px was tried and moved as many pixels the other way.
  - Badges: full pill, 22px high, medium weight, instead of a 6px-corner semibold chip. Inputs and selects: Secondary fill and 34px high.
  - Every page: the sidebar rows (Kosmos ghost Button) sit 1 to 2px lower and 1px right.
- Open states, checked headless (no baseline exists, images `dashboard-ticket14-open-*.png`): search dialog, delete question, drawer, speaker select and toast all open, work and close. Kosmos look: dialog footer is a gray band, the select menu opens over its trigger, the toast is at the bottom right, and the drawer shows a focus outline on the first tab when it opens.
- Not checked: the 404 console messages on /help and /download during the screenshot run were not compared with a run on the old code.

