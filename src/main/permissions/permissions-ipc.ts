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
    channel: "check-system-permissions",
    handler: () => permissionService.checkSystemPermissions(),
  });
  handle({
    channel: "request-microphone-permission",
    handler: () => permissionService.requestMicrophonePermission(),
  });
  handle({
    channel: "open-system-preferences",
    handler: (section) => permissionService.openSystemPreferences(section),
  });
}
