# 01: Owner picks the Kosmos preset

Status: done
Type: grilling
**Model:** Opus (a conversation with the owner about taste and trade-offs, not code)
Blocked by: None

## Question

Which Kosmos preset do Whisper's dashboard and desktop windows use: Warm, Soft, Console, Night or Iris? Read [presets.md](../presets.md) and the five files in [variants/](../variants/). Look at the live prototypes on the branches `proto/kosmos-dashboard` and `proto/kosmos-desktop`. The recommendation is Iris, with Night second. It is a recommendation, not a decision.

Ask the owner one question at a time, in Greek:

1. Which preset? Look at the desktop windows over a real call screen, not only the dashboard. Under glass the accent and the shapes matter more than the page color.
2. With or without the accent color? Every preset has a "no accent" version where buttons are the text color.
3. Should the dashboard follow the system's dark mode, or stay light? This matters most for Night and Console.
4. Is Geist an acceptable replacement for Inter on the dashboard and the system font on the desktop? Every screen changes because of it.
5. Size: Compact, Default or Comfortable? This changes spacing only.

## Done when

The answers are written under `## Answer`, and the spec's code sample in "Swap the preset in one line" names the chosen file.

## Answer

Decided by the owner in December 2026, after the live prototypes on `proto/kosmos-dashboard` and `proto/kosmos-desktop`:

1. **Preset: Soft**, with the blue accent, for the dashboard and the desktop.
2. **Accent: yes.** Buttons and the current item use the blue accent.
3. **Dashboard: light and dark.** It follows the system setting. The desktop stays dark only.
4. **Fonts: as in the approved prototypes.** The dashboard keeps Inter and the desktop keeps the system font (SF Pro). Geist Mono is used for numbers and code. Geist Sans is not adopted, so fewer screens change.
5. **Size: Default.**

Other decisions taken with the preset:

- The desktop keeps today's see-through glass. The owner sets how see-through it is with a slider in Settings, 0 to 100 in steps of 5, default 55. The blur and the 1px edge stay at every value ([ticket 13](13-desktop-transparency-slider.md)).
- Whisper's own icons stay, the Stealth glasses and hat included. Kosmos icons are used only where Whisper has none.
- The Ask window shows the model with its version ("Sonnet 5.5") and the effort level, and a context ring next to the composer ([ticket 14](14-ask-model-effort-and-context-ring.md)).
- No thumbs up or down on answers, ever.
- The Listen transcript shows "me" and "them" as bubbles on opposite sides ([ticket 10](10-desktop-ask-and-listen.md)).

## Comments
