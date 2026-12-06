import type { GlobalShortcut } from "electron";
import type { AskService } from "@/main/ask/ask-service";
import type { Direction, Windows } from "@/main/window/window-manager";
import { logger } from "@/main/logger/logger";
import {
  accelerator,
  KEYBIND_ACTIONS,
  KEYBINDS,
  type KeybindAction,
} from "@/shared/keybinds";

const log = logger.child({ module: "ShortcutsService" });

export type ShortcutsServiceDependencies = {
  globalShortcut: Pick<GlobalShortcut, "register" | "unregisterAll">;
  windows: Pick<
    Windows,
    | "toggleAllVisibility"
    | "isVisible"
    | "moveStep"
    | "moveToEdge"
    | "setIgnoreMouseEvents"
  >;
  ask: Pick<AskService, "toggleAskButton">;
};

export type ShortcutsService = ReturnType<typeof createShortcutsService>;

const WHILE_HIDDEN: KeybindAction[] = ["toggleVisibility"];

export function createShortcutsService({
  globalShortcut,
  windows,
  ask,
}: ShortcutsServiceDependencies) {
  let mouseEventsIgnored = false;

  const headerVisible = () => windows.isVisible({ window: "header" });
  const whileVisible = (run: () => void) => () => {
    if (headerVisible()) run();
  };
  const moveStep = (direction: Direction) =>
    whileVisible(() => windows.moveStep({ direction }));
  const snap = (direction: Direction) =>
    whileVisible(() => windows.moveToEdge({ direction }));

  const actions: Record<KeybindAction, () => void> = {
    moveUp: moveStep("up"),
    moveDown: moveStep("down"),
    moveLeft: moveStep("left"),
    moveRight: moveStep("right"),
    snapLeft: snap("left"),
    snapRight: snap("right"),
    toggleVisibility: () => toggleAllWindowsVisibility(),
    toggleClickThrough: () => {
      mouseEventsIgnored = !mouseEventsIgnored;
      windows.setIgnoreMouseEvents({
        window: "header",
        ignore: mouseEventsIgnored,
      });
    },
    nextStep: () => void ask.toggleAskButton({ fromShortcut: true }),
  };

  function register(action: KeybindAction) {
    const keys = accelerator(KEYBINDS[action]);
    try {
      if (!globalShortcut.register(keys, actions[action]))
        log.warn(
          { action, accelerator: keys },
          "Shortcut is held by another app",
        );
    } catch (err) {
      log.error(
        { err, action, accelerator: keys },
        "Failed to register shortcut",
      );
    }
  }

  function registerShortcuts(): void {
    globalShortcut.unregisterAll();
    const registered = headerVisible() ? KEYBIND_ACTIONS : WHILE_HIDDEN;
    registered.forEach(register);
    log.info({ actions: registered }, "Shortcuts registered");
  }

  function toggleAllWindowsVisibility(): void {
    windows.toggleAllVisibility({ visible: !headerVisible() });
    registerShortcuts();
  }

  return { registerShortcuts, toggleAllWindowsVisibility };
}
