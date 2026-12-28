import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import type { PermissionService } from "./permission-service";

export function registerPermissionsIpc({
  permissionService,
}: {
  permissionService: PermissionService;
}) {
  return registerHandlers({
    "permissions:check": () => permissionService.check(),
    "permissions:request-microphone": () =>
      permissionService.requestMicrophone(),
    "permissions:open-system-preferences": ({ pane }) =>
      permissionService.openSettings({ pane }),
  } satisfies Partial<IpcHandlers>);
}
