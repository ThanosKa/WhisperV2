import type { GlobalShortcut } from "electron";
import type { AskService } from "@/main/ask/ask-service";
import { recordShortcutStep } from "@/main/error-reports/steps";
import { logger } from "@/main/logger/logger";
import type { Direction, Windows } from "@/main/window/window-manager";
import {
  accelerator,
  KEYBIND_ACTIONS,
  KEYBINDS,
  type KeybindAction,
} from "@/shared/keybinds";

const log = logger.child({ module: "Shortcuts" });

export type ShortcutsServiceDependencies = {
  globalShortcut: Pick<GlobalShortcut, "register" | "unregisterAll">;
  windows: Pick<
    Windows,
    | "isVisible"
    | "toggleAllVisibility"
    | "moveStep"
    | "moveToEdge"
    | "setIgnoreMouseEvents"
  >;
  ask: Pick<AskService, "nextStep">;
};

export type ShortcutsService = {
  registerShortcuts: () => void;
  toggleAllWindowsVisibility: () => void;
};

export function createShortcutsService({
  globalShortcut,
  windows,
  ask,
}: ShortcutsServiceDependencies): ShortcutsService {
  let clickThrough = false;

  const headerShown = () => windows.isVisible({ window: "header" });
  const ifHeaderShown = (move: () => void) => () => {
    if (headerShown()) move();
  };
  const step = (direction: Direction) =>
    ifHeaderShown(() => windows.moveStep({ direction }));
  const snap = (direction: Direction) =>
    ifHeaderShown(() => windows.moveToEdge({ direction }));

  const onPress: Record<KeybindAction, () => void> = {
    toggleVisibility: toggleAllWindowsVisibility,
    toggleClickThrough() {
      clickThrough = !clickThrough;
      windows.setIgnoreMouseEvents({ window: "header", ignore: clickThrough });
    },
    nextStep: () => void ask.nextStep(),
    moveUp: step("up"),
    moveDown: step("down"),
    moveLeft: step("left"),
    moveRight: step("right"),
    snapLeft: snap("left"),
    snapRight: snap("right"),
  };

  function bind(action: KeybindAction) {
    const keys = accelerator(KEYBINDS[action]);
    try {
      const press = () => {
        recordShortcutStep({ action });
        onPress[action]();
      };
      if (!globalShortcut.register(keys, press))
        log.warn({ action, accelerator: keys }, "Shortcut held by another app");
    } catch (err) {
      log.error({ err, action, accelerator: keys }, "Shortcut not registered");
    }
  }

  function registerShortcuts() {
    globalShortcut.unregisterAll();
    const actions: readonly KeybindAction[] = headerShown()
      ? KEYBIND_ACTIONS
      : ["toggleVisibility"];
    actions.forEach(bind);
    log.info({ actions }, "Shortcuts registered");
  }

  function toggleAllWindowsVisibility() {
    windows.toggleAllVisibility({ visible: !headerShown() });
    registerShortcuts();
  }

  return { registerShortcuts, toggleAllWindowsVisibility };
}
