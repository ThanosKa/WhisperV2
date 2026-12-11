# The five Kosmos presets, side by side

**Σύντομα.** Και οι πέντε δουλεύουν. Προτείνω **Iris**, με δεύτερο το **Night**. Το Iris μοιάζει περισσότερο με το σημερινό Whisper (λευκό dashboard, ουδέτερο σκούρο γκρι στο γυαλί, μπλε-μωβ χρώμα που δεν μπερδεύεται με τα χρώματα κατάστασης). Το Night ταιριάζει αν θέλεις το overlay να μοιάζει με σκούρο όργανο. Η απόφαση είναι δική σου, στο [ticket 01](issues/01-owner-picks-the-preset.md).

This page compares the five Kosmos presets for Whisper's dashboard (`whisper_web/`) and desktop windows (`src/renderer/`). The values come from the Kosmos UI repo, `lib/presets/` and the generated `public/r/preset-<name>/DESIGN.md`. Each preset also has a full design file for Whisper in [variants/](variants/).

## Words used here

- **Kosmos preset.** One CSS file that sets the colors, the corner rounding and a few shape rules for every Kosmos component. Swapping the file re-skins both apps. It is not a Whisper Preset (School, Meetings, Sales and the others), so these docs always say "Kosmos preset".
- **Palette.** The set of colors, one set for light mode and one for dark mode.
- **Accent.** The one strong color. It fills the primary button, switches and checkboxes, and colors the focus ring and the current page in the sidebar.
- **Radius.** How round the corners are. Kosmos uses one ladder, from the checkbox (smallest) to a bottom sheet (largest).
- **Shadow ring and rim.** Kosmos draws the edge of a card or menu with a thin shadow, not a border. In dark mode it adds a 1px line of light inside the edge, called the rim.
- **Glass.** Every desktop window today is see-through: a dark tint over a blurred view of the screen behind it.

## What every preset shares

- Fonts are Geist Sans and Geist Mono. Today the dashboard uses Inter and the desktop uses the system font, so the text changes under every preset.
- Text sizes, spacing (button 30px, text field 34px, list row 36px), chart colors and the red, green and amber status colors are the same or close.
- Buttons, text fields and tabs keep the Kosmos shape under every preset.
- Each preset has light and dark, plus a "no accent" version where the accent is the text color.

## What glass does to a preset

The desktop windows keep their glass ([spec](spec.md#glass-on-the-desktop)). Under glass you see the screen behind the window more than the preset's page color. What stays visible is the accent, the corner shapes, the edge and rim, and the controls and menus inside the window, which are solid. The parked attempt in `.scratch/kosmos-presets/` found that Soft looked almost like today on the desktop for this reason. So on the desktop, judge a preset by its accent and its shapes, not by its page color.

## Warm

- **Look.** A cream page, warm grays and a near-black ink, with a saturated orange. Friendly and paper-like.
- **Palette.** Light page `oklch(0.975 0.004 106.5)` (cream), cards near-white, ink `oklch(0.263 0.013 100.5)`. Dark page `oklch(0.2 0.006 95)`, cards `oklch(0.23 0.006 95)`.
- **Radius.** 10px controls, 14px menus and dialogs, 16px cards.
- **Shadows.** The plain Kosmos rings. Warm has no style rules of its own.
- **Accent.** Orange, `oklch(0.545 0.2 40)` in light and `oklch(0.57 0.17 41)` in dark. Its hue sits between the red error color and the amber warning color.
- **Overlay during calls.** Loud. An orange Stop or Ask button pulls the eye during a call, and the warm gray tint looks muddy over a busy screen.
- **Dashboard afterwards.** Warm and readable. It moves furthest from today's white, neutral look.

## Soft

- **Look.** A cool gray page and white cards that float on deep, soft shadows. Pills for tags, segments and the sidebar. Calm and rounded.
- **Palette.** Light page `#f5f6f8`, cards `#ffffff`, ink `#1c1f24`. Dark page `#15171c`, cards `#1d2027`, menus `#22262e`.
- **Radius.** The roundest: 16px controls, 20px menus and dialogs, 22px cards.
- **Shadows and style.** Deep, diffuse, cool shadows instead of hairlines. The current sidebar item is a raised white pill. Titles are lighter (weight 550). Motion is slower (260ms).
- **Accent.** Blue, `oklch(0.537 0.232 261.9)` in light, focus ring `#6ea1ff` in dark. Close to today's Whisper blue.
- **Overlay during calls.** Its dark gray is almost neutral, so under glass it looks like today's windows. The very round corners suit the pill header, but the 16px buttons can look puffy in small windows.
- **Dashboard afterwards.** Its strongest side. The light dashboard looks soft and finished.

## Console

- **Look.** A developer tool. Near-black in dark, cool white in light, tight corners, uppercase mono labels.
- **Palette.** Light page `#f4f4f6`, cards `#ffffff`, ink `#18181d`. Dark page `#0c0c0f`, cards `#141417`, menus `#18181c`.
- **Radius.** The tightest: 6px controls, 10px menus, 12px cards, square 4px tags.
- **Shadows and style.** Hairline rings, and in dark a black outer ring with an inner rim. Table heads, sidebar group labels and menu labels are uppercase mono. Numbers line up (tabular figures). Motion is fast (120ms).
- **Accent.** Violet, `oklch(0.52 0.22 287)` in light, `#9b7dff` as text in dark.
- **Overlay during calls.** Crisp and dense, and the violet reads well on dark glass. The uppercase mono labels feel technical for people in a sales or school call.
- **Dashboard afterwards.** It is made for dark mode. In light it is clean but plain, and the dashboard is light today.

## Night

- **Look.** An instrument panel. A near-black page, each surface one step lighter and lit by a 1px rim. Focus glows.
- **Palette.** Light page `#f2f3f5`, cards `#ffffff`, sidebar `#e8eaed`. Dark page `#0d0e10`, cards `#15171a`, menus `#191b1f`, sidebar `#08090a`.
- **Radius.** 8px controls, 12px menus and dialogs, 14px cards.
- **Shadows and style.** Every surface has a rim, close to today's white window edge. Dark cards catch a faint light at the top. The current sidebar item is a raised key. Table heads are uppercase. Motion is quick (160ms). Dialogs in dark carry a faint accent glow.
- **Accent.** Mint, `oklch(0.49 0.11 172)` in light, `oklch(0.8 0.15 168)` as text and focus in dark. Its hue is close to the green success color, so "recording" and "saved" can look alike.
- **Overlay during calls.** The best fit for dark glass. The rim and the focus glow read well over any background.
- **Dashboard afterwards.** Made for dark mode. Its light version is good, but it looks its best if the dashboard also gets dark mode.

## Iris

- **Look.** Neutral and modern. A white page, light gray sidebar and soft black in dark. The current item is a raised key, tags are tinted pills.
- **Palette.** Light page `#ffffff`, cards `#fafafa`, ink `#121212`, border `#ededed`. Dark page `#161616`, cards `#1b1d20`, border `#232323`.
- **Radius.** 10px controls, 14px menus and dialogs. Panels and stat tiles are 10px. Side drawers are flush, full-height sheets with no corners.
- **Shadows and style.** Flat, light shadows. Idle sidebar items are gray with faint icons. Dialog and drawer backdrops blur 6px. Titles are weight 500. Motion is slow (350ms) on the larger moves.
- **Accent.** Blue-violet, `#4124fb` in light, `#6249ff` in dark, `#9585ff` as text in dark. Close to today's Whisper blue and far from every status color.
- **Overlay during calls.** Good. The neutral dark gray sits well under glass, pills match the pill header, and the blurred backdrop is already a glass idea. It adds little character of its own under glass.
- **Dashboard afterwards.** The closest to today's dashboard: white, neutral, with a clear current page.

## Comparison

| | Dashboard (light) | Overlay on glass | Accent vs status colors | Style rules to check | Closest to today |
| --- | --- | --- | --- | --- | --- |
| Warm | Warm, new look | Loud, muddy tint | Orange sits between red and amber | None | Far |
| Soft | Strongest | Looks like today | Clear | 4 | Close on desktop |
| Console | Plain | Crisp, technical | Clear | 12 | Far |
| Night | Good, best in dark | Best fit | Mint near green | 8 | Middle |
| Iris | Closest | Good, neutral | Clear | 36 | Closest |

"Style rules to check" counts the preset's CSS rules that reach components by name. More rules means more screens to look at after the swap.

## Recommendation (not a decision)

Iris. It keeps both apps close to how they look today, its accent stays apart from the status colors during a call, and its pills and blurred backdrops already match Whisper's glass. The cost is the largest rule set, so the screenshot review takes longer.

Night is the runner-up. Pick it if the overlay should feel like a dark instrument and you also want the dashboard in dark mode. Watch the mint next to the green success color.

The swap is one line ([spec](spec.md#swap-the-preset-in-one-line)), so you can change your mind after the migration.
