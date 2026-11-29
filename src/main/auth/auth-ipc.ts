import { z } from "zod";
import type { Windows } from "@/main/window/window-manager";
import { handle, on } from "@/main/ipc/typed-ipc";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Auth } from "./auth";
import type { CurrentUser } from "@/main/db/current-user";
import { toUserState } from "./user-state";

const log = logger.child({ module: "AuthIpc" });

type AuthIpcDependencies = {
  auth: Pick<Auth, "currentUser" | "startSignIn" | "signOut" | "subscribe">;
  windows: Pick<
    Windows,
    "openWindowNames" | "send" | "broadcast" | "executeJavaScript" | "reload"
  >;
};

/** The sign-in channels, and the notice every window gets when the user changes. */
export function registerAuthIpc({ auth, windows }: AuthIpcDependencies) {
  auth.subscribe((user) => broadcastUserState({ user, windows }));

  handle({
    channel: "get-current-user",
    handler: () => toUserState(auth.currentUser()),
  });
  handle({ channel: "start-webapp-auth", handler: () => auth.startSignIn() });
  // A no-op in main: the renderer resets its own auth state
  handle({
    channel: "reset-auth-state",
    handler: async () => ({ success: true }),
  });
  handle({
    channel: "sign-out",
    handler: async () => {
      await auth.signOut();
      return { success: true };
    },
  });

  // One window starting sign-in tells every window
  on({
    channel: "auth-started",
    listener: () => windows.broadcast({ channel: "auth-started", args: [] }),
  });
}

// What the localStorage clear below answers from the window.
const LocalStorageClearSchema = z.object({
  cleared: z.boolean(),
  error: z.string().optional(),
});

// Tells every open window who is signed in. On sign-out it also clears the dashboard's copy of the
// user in localStorage and reloads the window. Nothing is written to localStorage on sign-in: the
// dashboard reads the user from `/api/...`.
function broadcastUserState({
  user,
  windows,
}: {
  user: CurrentUser;
  windows: AuthIpcDependencies["windows"];
}) {
  const userState = toUserState(user);
  log.info(
    { uid: userState.currentUserId, isLoggedIn: userState.isLoggedIn },
    "Broadcasting user state change",
  );

  for (const window of windows.openWindowNames()) {
    windows.send({ window, channel: "user-state-changed", args: [userState] });
    if (userState.isLoggedIn) continue;

    log.info({ window }, "Clearing user from local webapp localStorage");
    windows
      .executeJavaScript({
        window,
        // Runs in the window, which has no logger: it answers how it went, and main logs it.
        code: `
                    (() => {
                        try {
                            localStorage.removeItem('whisper_user');
                            window.dispatchEvent(new Event('userInfoChanged'));
                            return { cleared: true };
                        } catch (error) {
                            return { cleared: false, error: String(error) };
                        }
                    })()
                `,
      })
      .then((result) => {
        const clear = LocalStorageClearSchema.safeParse(result);
        // No answer: the window closed first.
        if (!clear.success) return;
        if (clear.data.cleared)
          log.info(
            { window },
            "Local webapp user data cleared (unauthenticated)",
          );
        else
          log.warn(
            { window, error: clear.data.error },
            "Failed to clear user from localStorage",
          );
      })
      .catch((error: unknown) => {
        log.info(
          { window, error: errorMessage(error) },
          "Failed to execute localStorage clear script",
        );
      });
    // Redirect/reload to a neutral state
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
