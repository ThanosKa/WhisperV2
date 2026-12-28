import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import type { ShortcutsService } from "./shortcuts-service";

export function registerShortcutsIpc({
  shortcutsService,
}: {
  shortcutsService: Pick<ShortcutsService, "toggleAllWindowsVisibility">;
}) {
  return registerHandlers({
    "shortcuts:toggle-all-windows-visibility": () =>
      shortcutsService.toggleAllWindowsVisibility(),
  } satisfies Partial<IpcHandlers>);
}
