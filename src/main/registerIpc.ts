import { registerAppIpc } from './appIpc';
import { registerAskIpc } from './ask/askIpc';
import { registerAuthIpc } from './auth/authIpc';
import { registerAutoUpdateIpc } from './autoUpdateIpc';
import { registerListenIpc } from './listen/listenIpc';
import { registerPermissionsIpc } from './permissions/permissionsIpc';
import { registerSettingsIpc } from './settings/settingsIpc';
import { registerShortcutsIpc } from './shortcuts/shortcutsIpc';
import { registerWindowIpc } from './window/windowIpc';

// What every feature's `ipc` module needs, together: each one receives its own part.
type IpcDependencies = Parameters<typeof registerAppIpc>[0] &
    Parameters<typeof registerAuthIpc>[0] &
    Parameters<typeof registerPermissionsIpc>[0] &
    Parameters<typeof registerAutoUpdateIpc>[0] &
    Parameters<typeof registerSettingsIpc>[0] &
    Parameters<typeof registerShortcutsIpc>[0] &
    Parameters<typeof registerAskIpc>[0] &
    Parameters<typeof registerListenIpc>[0] &
    Parameters<typeof registerWindowIpc>[0];

/** Each feature registers its own channels (the list in shared/ipc.ts). The composition root calls this once. */
export function registerIpc({
    quit,
    auth,
    windows,
    permissionService,
    updater,
    isDevelopment,
    settingsService,
    shortcutsService,
    askService,
    listenService,
    dashboardUrl,
}: IpcDependencies) {
    registerAppIpc({ quit });
    registerAuthIpc({ auth, windows });
    registerPermissionsIpc({ permissionService });
    registerAutoUpdateIpc({ updater, windows, isDevelopment });
    registerSettingsIpc({ settingsService });
    registerShortcutsIpc({ shortcutsService });
    registerAskIpc({ askService });
    registerListenIpc({ listenService, settingsService });
    registerWindowIpc({ dashboardUrl });
}
