import type { Repositories } from "@/main/db/create-repositories";
import { mergeCloudPlan, type CloudPlan } from "@/main/db/repositories/user";
import type { Logger } from "@/main/logger/logger";
import type { DashboardData } from "@/main/webStack/dashboard-data";
import type { SessionRow } from "@/main/db/repositories/session";
import type { SessionId } from "@/shared/session-id";

type DesktopDataInputs = {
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
  log: Logger;
};

export function createDesktopData({
  repositories,
  currentUserId,
  currentCloudUser,
  log,
}: DesktopDataInputs): DashboardData {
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
    return (
      mergeCloudPlan({
        row: repositories.user.getById({ userId }),
        cloud: currentCloudUser(),
      }) ?? null
    );
  };

  const presets = () =>
    repositories.preset.getPresets({ userId: currentUserId() });

  return {
    profile: userProfile,
    sessions,
    sessionDetails,
    presets,
    renameSession: ({ sessionId, title }) =>
      ownSession({ sessionId, action: "rename" })
        ? repositories.session.updateTitle({ id: sessionId, title })
        : null,
    deleteSession: (sessionId) => {
      if (ownSession({ sessionId, action: "delete" })) {
        repositories.session.deleteWithRelatedData(sessionId);
      }
    },
    updatePreset: ({ id, changes }) => {
      repositories.preset.update({ id, changes, userId: currentUserId() });
    },
  };
}
