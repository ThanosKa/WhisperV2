import type { Repositories } from "@/main/db/create-repositories";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import { mergeCloudPlan } from "@/main/db/repositories/user";
import type { Logger } from "@/main/logger/logger";
import type { DashboardData } from "@/main/dashboard/dashboard-data";
import type { SessionId } from "@/shared/session-id";

type CurrentUserDataInputs = {
  repositories: Pick<Repositories, "session" | "user" | "preset"> & {
    ask: Pick<Repositories["ask"], "getAllAiMessagesBySessionId">;
    stt: Pick<Repositories["stt"], "getAllTranscriptsBySessionId">;
    summary: Pick<
      Repositories["summary"],
      "getSummaryBySessionId" | "getAllInsightsBySessionId"
    >;
  };
  currentUser: ReadCurrentUser;
  log: Logger;
};

export function createCurrentUserData({
  repositories,
  currentUser,
  log,
}: CurrentUserDataInputs): DashboardData {
  const currentUserId = () => userIdOf(currentUser());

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

  const questionCount = () =>
    sessions().reduce(
      (count, s) =>
        count +
        repositories.ask
          .getAllAiMessagesBySessionId(s.id)
          .filter((m) => m.role === "user").length,
      0,
    );

  const meetingSummaries = () =>
    sessions()
      .filter((s) => s.session_type === "listen")
      .flatMap((s) => repositories.summary.getSummaryBySessionId(s.id) ?? []);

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
    const user = currentUser();
    if (user.kind !== "signedIn") return null;
    return (
      mergeCloudPlan({
        row: repositories.user.getById({ userId: user.profile.uid }),
        cloud: user.profile,
      }) ?? null
    );
  };

  const presets = () =>
    repositories.preset.getPresets({ userId: currentUserId() });

  return {
    profile: userProfile,
    sessions,
    questionCount,
    meetingSummaries,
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
