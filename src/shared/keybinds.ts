type Modifier = "CommandOrControl" | "Shift";
type Key = "Up" | "Down" | "Left" | "Right" | "\\" | "M" | "Enter";

export type Keybind = readonly [...Modifier[], Key];

export const KEYBINDS = {
  moveUp: ["CommandOrControl", "Up"],
  moveDown: ["CommandOrControl", "Down"],
  moveLeft: ["CommandOrControl", "Left"],
  moveRight: ["CommandOrControl", "Right"],
  snapLeft: ["CommandOrControl", "Shift", "Left"],
  snapRight: ["CommandOrControl", "Shift", "Right"],
  toggleVisibility: ["CommandOrControl", "\\"],
  toggleClickThrough: ["CommandOrControl", "M"],
  nextStep: ["CommandOrControl", "Enter"],
} as const satisfies Record<string, Keybind>;

export type KeybindAction = keyof typeof KEYBINDS;

export const KEYBIND_ACTIONS = Object.keys(KEYBINDS).filter(
  (name): name is KeybindAction => Object.hasOwn(KEYBINDS, name),
);

export const accelerator = (keybind: Keybind): string => keybind.join("+");

const KEY_CAPS: Record<Key, string> = {
  Up: "↑",
  Down: "↓",
  Left: "←",
  Right: "→",
  "\\": "\\",
  M: "M",
  Enter: "↵",
};

const MODIFIER_CAPS: Record<"mac" | "other", Record<Modifier, string>> = {
  mac: { CommandOrControl: "⌘", Shift: "⇧" },
  other: { CommandOrControl: "Ctrl", Shift: "Shift" },
};

const modifierCaps = ({ isMac }: { isMac: boolean }) =>
  MODIFIER_CAPS[isMac ? "mac" : "other"];

export const modifierCap = ({ isMac }: { isMac: boolean }): string =>
  modifierCaps({ isMac }).CommandOrControl;

export function keyCaps({
  actions,
  isMac,
}: {
  actions: readonly KeybindAction[];
  isMac: boolean;
}): string[] {
  const caps = { ...modifierCaps({ isMac }), ...KEY_CAPS };
  return [
    ...new Set(
      actions.flatMap((action) => KEYBINDS[action].map((token) => caps[token])),
    ),
  ];
}
