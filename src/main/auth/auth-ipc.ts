import type { Windows } from "@/main/window/window-manager";
import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Auth } from "./auth";
import type { CurrentUser } from "@/main/auth/current-user";
import { toUserState } from "./user-state";

const log = logger.child({ module: "AuthIpc" });

type AuthIpcDependencies = {
  auth: Pick<Auth, "currentUser" | "startSignIn" | "signOut" | "subscribe">;
  windows: Pick<Windows, "openWindowNames" | "send" | "broadcast" | "reload">;
};

export function registerAuthIpc({ auth, windows }: AuthIpcDependencies) {
  auth.subscribe((user) => broadcastUserState({ user, windows }));

  return registerHandlers({
    "auth:get-current-user": () => toUserState(auth.currentUser()),
    "auth:start-webapp-auth": () => auth.startSignIn(),
    "settings:sign-out": async () => {
      await auth.signOut();
      return { success: true };
    },
    "auth:notify-started": () =>
      windows.broadcast({ channel: "auth:notify-started", args: [] }),
  } satisfies Partial<IpcHandlers>);
}

function broadcastUserState({
  user,
  windows,
}: {
  user: CurrentUser;
  windows: AuthIpcDependencies["windows"];
}) {
  const userState = toUserState(user);
  log.info(
    { isLoggedIn: userState.isLoggedIn },
    "Broadcasting user state change",
  );

  for (const window of windows.openWindowNames()) {
    windows.send({
      window,
      channel: "auth:user-state-changed",
      args: [userState],
    });
    if (userState.isLoggedIn) continue;

    try {
      windows.reload({ window });
    } catch (error) {
      log.warn(
        { window, error: errorMessage(error) },
        "Failed to reload window after logout",
      );
    }
  }
}
