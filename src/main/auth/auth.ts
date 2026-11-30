import type Store from "electron-store";
import { z } from "zod";
import {
  UserProfileSchema,
  userIdOf,
  type CurrentUser,
  type UserProfile,
} from "@/main/db/current-user";
import type { createSessionRepository } from "@/main/db/repositories/session";
import type { createUserRepository } from "@/main/db/repositories/user";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { SignInStart } from "@/shared/ipc-types";

const log = logger.child({ module: "Auth" });

const ApiEnvelopeSchema = z.object({
  success: z.boolean().optional(),
  error: z.string().optional(),
  data: z.unknown().optional(),
});

const SessionInitDataSchema = z.object({ session_uuid: z.string().min(1) });

const SessionStatusDataSchema = z.object({ status: z.string() });

/** The user fields a sign-in deep link carries. */
export type DeepLinkUser = { uid: string; email: string; displayName: string };

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type AuthDependencies = {
  store: Pick<Store<Record<string, unknown>>, "get" | "set" | "clear">;
  apiBaseUrl: string;
  fetch: Fetch;
  openBrowser: (url: string) => Promise<void>;
  users: Pick<ReturnType<typeof createUserRepository>, "findOrCreate">;
  sessions: Pick<
    ReturnType<typeof createSessionRepository>,
    "endAllActiveSessions"
  >;
};

type UserListener = (user: CurrentUser) => void;

export type Auth = Awaited<ReturnType<typeof startAuth>>;

const signedOut: CurrentUser = { kind: "signedOut" };

const shortId = (sessionUuid: string) => `${sessionUuid.substring(0, 8)}...`;

function whisperAppAuth({
  apiBaseUrl,
  fetch,
}: Pick<AuthDependencies, "apiBaseUrl" | "fetch">) {
  const jsonGet = (url: string) =>
    fetch(url, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

  async function readEnvelope({
    response,
    failure,
  }: {
    response: Response;
    failure: string;
  }): Promise<unknown> {
    const envelope = ApiEnvelopeSchema.safeParse(await response.json());
    if (!envelope.success) {
      throw new Error(
        `${failure}: unexpected response from WhisperAPP (${z.prettifyError(envelope.error)})`,
      );
    }
    if (!response.ok || !envelope.data.success) {
      throw new Error(envelope.data.error || failure);
    }
    return envelope.data.data;
  }

  async function initSession(): Promise<string> {
    const response = await fetch(`${apiBaseUrl}/api/auth/session/init`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    if (!response.ok) {
      throw new Error(`Session initialization failed: ${response.status}`);
    }
    const init = ApiEnvelopeSchema.extend({
      data: SessionInitDataSchema,
    }).safeParse(await response.json());
    if (!init.success || !init.data.success) {
      throw new Error("Invalid session initialization response");
    }
    return init.data.data.session_uuid;
  }

  async function profileOf(sessionUuid: string): Promise<UserProfile> {
    const statusResponse = await jsonGet(
      `${apiBaseUrl}/api/auth/session/${sessionUuid}`,
    );
    const status = SessionStatusDataSchema.safeParse(
      await readEnvelope({
        response: statusResponse,
        failure: `HTTP ${statusResponse.status}: Session validation failed`,
      }),
    );
    if (!status.success) {
      throw new Error(
        `Session validation failed: unexpected session status (${z.prettifyError(status.error)})`,
      );
    }
    if (status.data.status !== "authenticated") {
      throw new Error(`Session status: ${status.data.status}`);
    }

    const profileResponse = await jsonGet(
      `${apiBaseUrl}/api/auth/user-by-session/${sessionUuid}`,
    );
    const profile = UserProfileSchema.safeParse(
      await readEnvelope({
        response: profileResponse,
        failure: `Failed to fetch user profile: ${profileResponse.status}`,
      }),
    );
    if (!profile.success) {
      throw new Error(
        `Failed to fetch user profile: unexpected profile (${z.prettifyError(profile.error)})`,
      );
    }
    return profile.data;
  }

  return { initSession, profileOf };
}

/**
 * Who is signed in, sign-in from the browser link, sign-out, and a notice when the user changes.
 * Starting restores the stored session, if WhisperAPP still accepts it.
 */
export async function startAuth({
  store,
  apiBaseUrl,
  fetch,
  openBrowser,
  users,
  sessions,
}: AuthDependencies) {
  const whisperApp = whisperAppAuth({ apiBaseUrl, fetch });
  let current: CurrentUser = signedOut;
  const listeners = new Set<UserListener>();

  function setCurrent(next: CurrentUser): void {
    const changed = userIdOf(next) !== userIdOf(current);
    current = next;
    if (!changed) return;
    for (const listener of listeners) {
      try {
        listener(next);
      } catch (err) {
        log.error(
          { err, uid: userIdOf(next) },
          "A user change listener failed",
        );
      }
    }
  }

  function signInAs({
    profile,
    sessionUuid,
  }: {
    profile: UserProfile;
    sessionUuid: string;
  }): void {
    log.info({ uid: profile.uid }, "User signed in");
    try {
      users.findOrCreate(profile);
    } catch (err) {
      log.error(
        { err, uid: profile.uid },
        "Failed to sync user to local database",
      );
    }
    store.set("sessionUuid", sessionUuid);
    store.set("userProfile", profile);
    setCurrent({ kind: "signedIn", profile, sessionUuid });
  }

  async function startSignIn(): Promise<SignInStart> {
    try {
      const sessionUuid = await whisperApp.initSession();
      log.info(
        { sessionUuid: shortId(sessionUuid) },
        "Opening the session page",
      );
      await openBrowser(`${apiBaseUrl}/session/${sessionUuid}`);
      return { success: true, sessionUuid };
    } catch (err) {
      log.error({ err }, "Failed to start sign-in");
      return { success: false, error: errorMessage(err) };
    }
  }

  async function completeSignIn({
    sessionUuid,
    deepLinkUser = null,
  }: {
    sessionUuid: string;
    deepLinkUser?: DeepLinkUser | null;
  }): Promise<void> {
    log.info(
      { sessionUuid: shortId(sessionUuid) },
      "Validating the signed-in session",
    );
    const validated = await whisperApp.profileOf(sessionUuid);
    const profile =
      deepLinkUser && deepLinkUser.uid && deepLinkUser.email
        ? {
            ...validated,
            displayName:
              deepLinkUser.displayName || validated.displayName || "User",
          }
        : validated;
    signInAs({ profile, sessionUuid });
  }

  function readStoredSession(): {
    sessionUuid: string;
    profile: UserProfile;
  } | null {
    const sessionUuid = z.string().safeParse(store.get("sessionUuid"));
    const storedProfile = store.get("userProfile");
    if (!sessionUuid.success || storedProfile === undefined) return null;
    const profile = UserProfileSchema.safeParse(storedProfile);
    if (!profile.success) {
      log.warn(
        { issues: z.prettifyError(profile.error) },
        "Ignoring a stored user profile that does not parse",
      );
      return null;
    }
    return { sessionUuid: sessionUuid.data, profile: profile.data };
  }

  async function restoreStoredSession(): Promise<void> {
    const stored = readStoredSession();
    if (!stored) {
      log.info("No stored session found, remaining unauthenticated");
      store.clear();
      return;
    }
    try {
      log.info(
        { sessionUuid: shortId(stored.sessionUuid), uid: stored.profile.uid },
        "Validating stored session",
      );
      signInAs({
        profile: await whisperApp.profileOf(stored.sessionUuid),
        sessionUuid: stored.sessionUuid,
      });
      log.info({ uid: userIdOf(current) }, "Restored session from storage");
    } catch (error) {
      log.info(
        { error: errorMessage(error) },
        "Stored session invalid, clearing",
      );
      store.clear();
    }
  }

  async function signOut(): Promise<void> {
    try {
      sessions.endAllActiveSessions({ userId: userIdOf(current) });
      if (current.kind === "signedIn")
        log.info(
          { uid: current.profile.uid },
          "Clearing user data for logged-out user",
        );
      store.clear();
      setCurrent(signedOut);
      log.info("User sign-out completed");
    } catch (err) {
      log.error({ err }, "Error signing out");
    }
  }

  await restoreStoredSession();

  return {
    currentUser: (): CurrentUser => current,
    startSignIn,
    completeSignIn,
    signOut,
    subscribe: (listener: UserListener): void => {
      listeners.add(listener);
    },
    unsubscribe: (listener: UserListener): void => {
      listeners.delete(listener);
    },
  };
}
