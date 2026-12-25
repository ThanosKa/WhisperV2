import type { Repositories } from "@/main/db/create-repositories";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import type {
  DashboardData,
  DashboardProfile,
} from "@/main/dashboard/dashboard-data";
import type { SessionId } from "@/shared/session-id";

type CurrentUserDataInputs = {
  repositories: Pick<Repositories, "conversations" | "preset">;
  currentUser: ReadCurrentUser;
  liveSessionId: () => SessionId | null;
};

export function createCurrentUserData({
  repositories: { conversations, preset },
  currentUser,
  liveSessionId,
}: CurrentUserDataInputs): DashboardData {
  const currentUserId = () => userIdOf(currentUser());

  const mine = () => {
    const uid = currentUserId();
    return uid ? conversations.forUser(uid) : null;
  };

  const sessions = () => mine()?.list() ?? [];

  const questionCount = () =>
    sessions().reduce(
      (count, { id }) =>
        count +
        conversations
          .of(id)
          .askTurns()
          .filter(({ role }) => role === "user").length,
      0,
    );

  const meetingSummaries = () =>
    sessions()
      .filter((s) => s.session_type === "listen")
      .flatMap(({ id }) => conversations.of(id).summary() ?? []);

  const userProfile = (): DashboardProfile | null => {
    const user = currentUser();
    if (user.kind !== "signedIn") return null;
    const { uid, displayName, email, plan } = user.profile;
    return {
      uid,
      display_name: displayName ?? "",
      email: email ?? "",
      plan: plan ?? null,
    };
  };

  const presets = () => preset.getPresets({ userId: currentUserId() });

  return {
    profile: userProfile,
    sessions,
    liveSessionId,
    questionCount,
    meetingSummaries,
    sessionDetails: (sessionId) => mine()?.details(sessionId) ?? null,
    presets,
    renameSession: (rename) => mine()?.rename(rename) ?? null,
    deleteSession: (sessionId) => mine()?.remove(sessionId) ?? null,
    updatePreset: ({ id, changes }) => {
      preset.update({ id, changes, userId: currentUserId() });
    },
  };
}
