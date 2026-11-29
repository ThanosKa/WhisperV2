import { handle } from "../ipc/typedIpc";
import type { ShortcutsService } from "./shortcutsService";

/** The channels the header and Settings windows use to show the shortcuts and toggle the windows. */
export function registerShortcutsIpc({
  shortcutsService,
}: {
  shortcutsService: Pick<
    ShortcutsService,
    "loadKeybinds" | "toggleAllWindowsVisibility"
  >;
}) {
  handle({
    channel: "settings:getCurrentShortcuts",
    handler: () => shortcutsService.loadKeybinds(),
  });
  handle({
    channel: "shortcut:toggleAllWindowsVisibility",
    handler: () => shortcutsService.toggleAllWindowsVisibility(),
  });
}
