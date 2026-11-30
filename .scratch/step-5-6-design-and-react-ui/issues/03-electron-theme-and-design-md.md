# 03: The Electron theme file, the merged palette and its DESIGN.md

**What to build:** every color, shadow, radius, type and motion value of the Electron UI lives in one theme file under Kosmos's variable names; the Lit CSS reads it, and the user sees no change. The colors are merged into a small palette. `src/renderer/DESIGN.md` records the tokens. Follows [the spec](../spec.md), "Step 5: tokens and DESIGN.md".

**Blocked by:** 02

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Measures and judges which colors merge, and maps 114 colors, 37 shadows, 15 radii and 13 font sizes to token names.

- [x] One theme file holds every value, under the names of Kosmos's `tokens` item; Whisper values with no Kosmos name get a new variable in Kosmos's naming style. One dark set, no light/dark switch
- [x] Colors merge only when their CIEDE2000 difference is under 2, measured on the color drawn over the surface it sits on, alpha included. Font sizes, radii, shadows, easings and durations become tokens as they are; only identical values share one
- [x] The theme file is loaded in the three HTML pages, and every literal value in the Lit CSS is replaced by its variable. A search of the Lit CSS finds no color, shadow or radius literal left
- [ ] Every screenshot (the six and ticket 02's) passes at today's tolerance with no re-baseline. A merge that fails a screenshot is undone, and the two colors stay separate tokens
- [x] The comments record every merge (old value to token) and the final token count
- [x] `src/renderer/DESIGN.md` follows `DESIGN.skeleton.md` in the workspace's parent folder, written like `DESIGN.example-paws-and-paths.md`: colors, typography, spacing (Tailwind's scale, no arbitrary pixel values), radius, elevation, motion, and component tokens; it says the theme file is the one place for values
- [x] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [x] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [x] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

### 2026-11-29, implementation (agent)

**What changed**
- `src/renderer/styles/theme.css`: one `:root` block, one dark set, 169 tokens: 89 colors, 13 shadows, 18 radii, 7 font families, 14 font sizes, 17 durations, 11 easings. Kosmos names where a Kosmos role fits (`--background`, `--foreground`, `--muted-foreground`, `--border`, `--destructive`, `--success`, `--warning`, `--shadow-control/card/popover/lift`, `--radius-sm/md/lg/xl/2xl/3xl/full`, `--font-sans/mono`, `--text-caption/small/body/title/lead/heading/display/hero`, `--transition-duration-instant/fast/base/overlay/slow/reveal`, `--ease-power3-out`); new names in Kosmos's style for the rest (`--white-aNN`, `--black-aNN`, `--gray-N[-aNN]`, Tailwind palette names such as `--blue-500`, `--system-blue`, `--syntax-*`, ...). All listed in `src/renderer/DESIGN.md`.
- The three HTML pages link it before their own styles. 1010 literals in 14 Lit CSS files and 2 pages now read `var(--name)`. `content.html`'s old `:root` variables were unused except `--text-color` (WhisperApp), so they are gone and WhisperApp reads `--foreground-soft` (#e5e5e7, the same value).
- `src/renderer/DESIGN.md`: the skeleton's sections, matching `whisper_web/DESIGN.md` (YAML tokens, Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Motion, Components, Do's and Don'ts), says the theme file is the one place for values.

**Calls I made (owner may want to check)**
- Merge surface: the windows are translucent, so the surface under a color is the desktop, unknown. A pair merges only if its CIEDE2000 is under 2 over black, over white and over #666666 (the gray a screenshot shows under a window), alpha included, composited in sRGB like the browser. The greedy pass takes the most-used value as the token.
- Kept as literals, by design: animation delays (staggers, like spacing), blur radii, font weights and line heights, `transparent`/`currentColor`, the color inside Listen's `url(data:...)` select arrow, and SVG `stroke="white"`/`fill="white"` attributes in MainHeader, PermissionHeader and SettingsView templates (SVG attributes and data URLs cannot read variables).
- Non-color values only share a token when identical: 9000px (`--radius-capsule`) and 9999px (`--radius-full`) stay apart, as do 0.08s/0.1s, 5px/6px/7px.

**Merges (16), for ticket 16 to undo one that fails a screenshot** (ΔE = worst CIEDE2000 over black, white and #666; the last two are fully transparent and draw identically)

| Old value | Where (file × uses) | ΔE | Token (value) |
| --- | --- | --- | --- |
| `rgba(255, 255, 255, 0.08)` | auth-header ×1, main-header ×1, listen-view ×1, summary-view ×1 | 1.54 | `--border` (`rgba(255, 255, 255, 0.1)`) |
| `rgba(255, 255, 255, 0.12)` | recovery-toast ×2 | 1.60 | `--border` (`rgba(255, 255, 255, 0.1)`) |
| `rgba(255, 255, 255, 0.07)` | ask-view ×1 | 1.20 | `--white-a5` (`rgba(255, 255, 255, 0.05)`) |
| `rgba(255, 255, 255, 0.18)` | auth-header ×1, main-header ×1, ask-view ×1 | 1.63 | `--white-a20` (`rgba(255, 255, 255, 0.2)`) |
| `rgba(255, 255, 255, 0.17)` | auth-header ×2, main-header ×2, listen-view ×2 | 1.61 | `--white-a15` (`rgba(255, 255, 255, 0.15)`) |
| `rgba(255, 255, 255, 0.14)` | auth-header ×1, main-header ×1 | 0.80 | `--white-a15` (`rgba(255, 255, 255, 0.15)`) |
| `rgba(11, 11, 11, 0.65)` | permission-header ×1 | 0.89 | `--gray-11-a66` (`rgba(11, 11, 11, 0.66)`) |
| `rgba(255, 255, 255, 0.02)` | ask-view ×1, plan-view ×1 | 1.16 | `--white-a0` (`rgba(255, 255, 255, 0)`) |
| `rgba(11, 11, 11, 0.95)` | listen-view ×1, plan-view ×1 | 1.66 | `--black-a90` (`rgba(0, 0, 0, 0.9)`) |
| `#7BC5FF` | ask-view ×1 | 1.34 | `--blue-74c0fc` (`#74c0fc`) |
| `rgba(255, 59, 48, 0.1)` | settings-view ×1 | 1.14 | `--red-500-a10` (`rgba(239, 68, 68, 0.1)`) |
| `#ff6b6b` | stt-view ×1 | 1.64 | `--red-400` (`#f87171`) |
| `rgba(96, 165, 250, 0.1)` | ask-view ×1 | 0.82 | `--blue-4a9eff-a10` (`rgba(74, 158, 255, 0.1)`) |
| `#5AAFFF` | ask-view ×1 | 1.99 | `--blue-4dabf7` (`#4dabf7`) |
| `rgba(59, 130, 246, 0)` | permission-header ×1 | 0.00 | `--white-a0` (`rgba(255, 255, 255, 0)`) |
| `rgba(0, 0, 0, 0)` | ask-view ×1 | 0.00 | `--white-a0` (`rgba(255, 255, 255, 0)`) |

105 distinct color values (103 counting the three fully transparent ones as one) became 89 color tokens. To undo a merge: add a token with the old value to `theme.css` and DESIGN.md, point the use at it, and remove its row from `merges` in `tests/unit/renderer/theme-literals.before.json`.

**No visible change, proved offline** (`tests/unit/renderer/theme.test.ts`, with `tests/support/litCss.ts` and `tests/support/colorDifference.ts`)
- `theme-literals.before.json` holds, file by file in order, the 1010 literals the Lit CSS wrote before (extracted from the pre-change source), plus the 16 merges. The test reads each file's theme variables in order and checks each resolves to the same value (colors compared as parsed RGBA), or is a recorded merge whose ΔE it recomputes under 2 over every surface. A mutation check (0.3 to 0.31 on one white, 8px to 9px on one radius) fails it.
- Also tested: the theme link in the three pages, no color/shadow/radius/type/motion literal left in the Lit CSS, every `var()` without a fallback is defined, every token is named in DESIGN.md. CIEDE2000 is checked against Sharma, Wu and Dalal's published pairs.
- Not run: the Electron suite and its screenshots (owner, 2026-11-29: ticket 16).

**Checks**
- `pnpm type-check`: pass.
- `pnpm test`: 49 files, 531 tests pass (48 of them new in `tests/unit/renderer`). One earlier full run failed `tests/unit/auth/auth.test.ts` at collection once; it passed alone and in the next two full runs (flake, not touched by this ticket).
- `pnpm run build:all`: builds.
- `pnpm lint`: skipped (no config), no lint rule added or silenced.

