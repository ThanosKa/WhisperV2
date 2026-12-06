import { handle } from "@/main/ipc/typed-ipc";
import type { ShortcutsService } from "./shortcuts-service";

export function registerShortcutsIpc({
  shortcutsService,
}: {
  shortcutsService: Pick<ShortcutsService, "toggleAllWindowsVisibility">;
}) {
  handle({
    channel: "shortcut:toggleAllWindowsVisibility",
    handler: () => shortcutsService.toggleAllWindowsVisibility(),
  });
}
