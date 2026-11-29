import { handle } from "@/main/ipc/typed-ipc";
import type { PermissionService } from "./permission-service";

/** The permission header's channels: read the macOS permissions, ask for the microphone, open a settings pane. */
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
