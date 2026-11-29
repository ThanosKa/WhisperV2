import type { Repositories } from "@/main/db/create-repositories";
import { mergeCloudPlan, type CloudPlan } from "@/main/db/repositories/user";
import type { Logger } from "@/main/logger/logger";
import type { SettingsService } from "@/main/settings/settings-service";
import type { SessionRow } from "@/main/db/repositories/session";
import type { SessionId } from "@/shared/session-id";

/** What the dashboard API reads and writes: main's repositories, who is signed in, and the preset notice. */
export type WebAppDependencies = {
  repositories: Pick<Repositories, "session" | "user" | "preset"> & {
    ask: Pick<Repositories["ask"], "getAllAiMessagesBySessionId">;
    stt: Pick<Repositories["stt"], "getAllTranscriptsBySessionId">;
    summary: Pick<
      Repositories["summary"],
      "getSummaryBySessionId" | "getAllInsightsBySessionId"
    >;
  };
  currentUserId: () => string | null;
  /** The signed-in profile from WhisperAPP, for its plan and quota. */
  currentCloudUser: () => CloudPlan | null;
  notifyPresetUpdate: SettingsService["notifyPresetUpdate"];
  log: Logger;
};

// The reads that several routes share. Each takes the signed-in user from `currentUserId`, as the
// `web-data-request` handlers in index.ts did: the `X-User-ID` header never chose whose data comes back.
export function createDesktopData({
  repositories,
  currentUserId,
  currentCloudUser,
  log,
}: WebAppDependencies) {
  const isCurrentUsersSession = ({
    sessionOwner,
  }: {
    sessionOwner: string | undefined;
  }) => {
    const currentUid = currentUserId();
    return !!currentUid && sessionOwner === currentUid;
  };

  /** `session` if the signed-in user owns it; otherwise null, with the blocked access logged. */
  const ownedOrNull = ({
    session,
    sessionId,
    action,
  }: {
    session: SessionRow | undefined;
    sessionId: SessionId;
    action: string;
  }) => {
    if (!session || !isCurrentUsersSession({ sessionOwner: session.uid })) {
      log.warn(
        {
          sessionId,
          sessionOwner: session?.uid,
          currentUid: currentUserId(),
          action,
        },
        "Session access by another user blocked",
      );
      return null;
    }
    return session;
  };

  /** The session, if the signed-in user owns it. */
  const ownSession = ({
    sessionId,
    action,
  }: {
    sessionId: SessionId;
    action: string;
  }) =>
    ownedOrNull({
      session: repositories.session.getById(sessionId),
      sessionId,
      action,
    });

  const sessions = () =>
    repositories.session.getAllByUserId({ userId: currentUserId() });

  /** A session with its transcripts, messages, summary and, while it runs, its insights; null when missing or not the user's. */
  const sessionDetails = (sessionId: SessionId) => {
    // A missing session is just not found; only another user's session logs a blocked access.
    const found = repositories.session.getById(sessionId);
    if (!found) return null;
    const session = ownedOrNull({
      session: found,
      sessionId,
      action: "details",
    });
    if (!session) return null;
    return {
      session,
      transcripts: repositories.stt.getAllTranscriptsBySessionId(sessionId),
      ai_messages: repositories.ask.getAllAiMessagesBySessionId(sessionId),
      summary: repositories.summary.getSummaryBySessionId(sessionId),
      insights: session.ended_at
        ? null
        : repositories.summary.getAllInsightsBySessionId(sessionId),
    };
  };

  /** The signed-in user's row, with the plan and quota from WhisperAPP added. */
  const userProfile = () => {
    const userId = currentUserId();
    if (!userId) {
      log.warn("Cannot get user: not authenticated");
      return null;
    }
    // `undefined` when there is no row yet and no plan: the batch answer then has no `profile` key, as before.
    return mergeCloudPlan({
      row: repositories.user.getById({ userId }),
      cloud: currentCloudUser(),
    });
  };

  const presets = () =>
    repositories.preset.getPresets({ userId: currentUserId() });

  return { ownSession, sessions, sessionDetails, userProfile, presets };
}

export type DesktopData = ReturnType<typeof createDesktopData>;
