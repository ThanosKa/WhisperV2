import type { UserState } from "@/shared/ipc-types";
import type { CurrentUser } from "@/main/auth/current-user";

export function toUserState(user: CurrentUser): UserState {
  const profile = user.kind === "signedIn" ? user.profile : null;
  return {
    isLoggedIn: !!profile,
    currentUser: profile
      ? {
          uid: profile.uid,
          displayName: profile.displayName,
          email: profile.email,
          plan: profile.plan,
          apiQuota: profile.apiQuota,
          sttQuota: profile.sttQuota,
        }
      : null,
  };
}
