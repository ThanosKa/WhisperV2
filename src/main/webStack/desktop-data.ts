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
  currentCloudUser: () => CloudPlan | null;
  notifyPresetUpdate: SettingsService["notifyPresetUpdate"];
  log: Logger;
};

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

  const sessionDetails = (sessionId: SessionId) => {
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

  const userProfile = () => {
    const userId = currentUserId();
    if (!userId) {
      log.warn("Cannot get user: not authenticated");
      return null;
    }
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
