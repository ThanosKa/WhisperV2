import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import type { PermissionService } from "./permission-service";

export function registerPermissionsIpc({
  permissionService,
}: {
  permissionService: Pick<
    PermissionService,
    | "checkSystemPermissions"
    | "requestMicrophonePermission"
    | "openSystemPreferences"
  >;
}) {
  return registerHandlers({
    "permissions:check": () => permissionService.checkSystemPermissions(),
    "permissions:request-microphone": () =>
      permissionService.requestMicrophonePermission(),
    "permissions:open-system-preferences": ({ pane }) =>
      permissionService.openSystemPreferences(pane),
  } satisfies Partial<IpcHandlers>);
}
