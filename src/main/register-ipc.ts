import type { IpcHandlers } from "./ipc/typed-ipc";
import { registerAppIpc } from "./app-ipc";
import { registerAskIpc } from "./ask/ask-ipc";
import { registerAuthIpc } from "./auth/auth-ipc";
import { registerAutoUpdateIpc } from "./updates/auto-update-ipc";
import { registerListenIpc } from "./listen/listen-ipc";
import { registerPermissionsIpc } from "./permissions/permissions-ipc";
import { registerSettingsIpc } from "./settings/settings-ipc";
import { registerShortcutsIpc } from "./shortcuts/shortcuts-ipc";
import { registerWindowIpc } from "./window/window-ipc";

type IpcDependencies = Parameters<typeof registerAppIpc>[0] &
  Parameters<typeof registerAuthIpc>[0] &
  Parameters<typeof registerPermissionsIpc>[0] &
  Parameters<typeof registerAutoUpdateIpc>[0] &
  Parameters<typeof registerSettingsIpc>[0] &
  Parameters<typeof registerShortcutsIpc>[0] &
  Parameters<typeof registerAskIpc>[0] &
  Parameters<typeof registerListenIpc>[0] &
  Parameters<typeof registerWindowIpc>[0];

export function registerIpc({
  quit,
  auth,
  windows,
  permissionService,
  updater,
  isDevelopment,
  presets,
  shortcutsService,
  aiSettings,
  credits,
  errorReports,
  transparency,
  askService,
  listenService,
  dashboardUrl,
}: IpcDependencies) {
  return {
    ...registerAppIpc({ quit }),
    ...registerAuthIpc({ auth, windows }),
    ...registerPermissionsIpc({ permissionService }),
    ...registerAutoUpdateIpc({ updater, windows, isDevelopment }),
    ...registerSettingsIpc({
      aiSettings,
      credits,
      errorReports,
      transparency,
    }),
    ...registerShortcutsIpc({ shortcutsService }),
    ...registerAskIpc({ askService }),
    ...registerListenIpc({ listenService, presets }),
    ...registerWindowIpc({ dashboardUrl }),
  } satisfies IpcHandlers;
}
