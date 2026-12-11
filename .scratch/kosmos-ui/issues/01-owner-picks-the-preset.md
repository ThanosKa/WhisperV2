# 01: Owner picks the Kosmos preset

Status: open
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

## Comments
