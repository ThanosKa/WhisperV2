import type { Windows } from "@/main/window/window-manager";
import { handle, on } from "@/main/ipc/typed-ipc";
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

  handle({
    channel: "auth:get-current-user",
    handler: () => toUserState(auth.currentUser()),
  });
  handle({
    channel: "auth:start-webapp-auth",
    handler: () => auth.startSignIn(),
  });
  handle({
    channel: "settings:sign-out",
    handler: async () => {
      await auth.signOut();
      return { success: true };
    },
  });

  on({
    channel: "auth:notify-started",
    listener: () =>
      windows.broadcast({ channel: "auth:notify-started", args: [] }),
  });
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
