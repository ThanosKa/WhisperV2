import type { CurrentUser } from './auth';

type UserMode = 'unauthenticated' | 'webapp';

/**
 * The user state the windows show (the header, Settings, the plan tooltip): the answer to
 * `get-current-user` and the payload of `user-state-changed`, with the plan and quotas from the
 * signed-in profile.
 */
export function toUserState(user: CurrentUser) {
    const profile = user.kind === 'signedIn' ? user.profile : null;
    const currentUserMode: UserMode = profile ? 'webapp' : 'unauthenticated';
    return {
        currentUserMode,
        hasCurrentUser: !!profile,
        currentUserId: profile?.uid ?? null,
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

export type UserState = ReturnType<typeof toUserState>;
