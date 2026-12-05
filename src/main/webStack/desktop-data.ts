import type { Repositories } from "@/main/db/create-repositories";
import { mergeCloudPlan, type CloudPlan } from "@/main/db/repositories/user";
import type { Logger } from "@/main/logger/logger";
import type { DashboardData } from "@/main/webStack/dashboard-data";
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
  const ownSession = ({
    sessionId,
    action,
  }: {
    sessionId: SessionId;
    action: string;
  }) => {
    const session = repositories.session.getById(sessionId);
    if (!session) return null;
    const currentUid = currentUserId();
    if (!currentUid || session.uid !== currentUid) {
      log.warn(
        { sessionId, sessionOwner: session.uid, currentUid, action },
        "Session access by another user blocked",
      );
      return null;
    }
    return session;
  };

  const sessions = () =>
    repositories.session.getAllByUserId({ userId: currentUserId() });

  const sessionDetails = (sessionId: SessionId) => {
    const session = ownSession({ sessionId, action: "details" });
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
    if (!userId) return null;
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
    deleteSession: (sessionId) =>
      ownSession({ sessionId, action: "delete" })
        ? repositories.session.deleteWithRelatedData(sessionId)
        : null,
    updatePreset: ({ id, changes }) => {
      repositories.preset.update({ id, changes, userId: currentUserId() });
    },
  };
}
