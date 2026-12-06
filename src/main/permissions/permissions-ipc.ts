import { handle } from "@/main/ipc/typed-ipc";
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
  handle({
    channel: "permissions:check",
    handler: () => permissionService.checkSystemPermissions(),
  });
  handle({
    channel: "permissions:request-microphone",
    handler: () => permissionService.requestMicrophonePermission(),
  });
  handle({
    channel: "permissions:open-system-preferences",
    handler: (section) => permissionService.openSystemPreferences(section),
  });
}
