import type { UserState } from '../../shared/ipcTypes';
import type { CurrentUser } from '../db/currentUser';

/** The user state the windows show (shared/ipcTypes.ts), for the user `auth` holds. */
export function toUserState(user: CurrentUser): UserState {
    const profile = user.kind === 'signedIn' ? user.profile : null;
    return {
        currentUserMode: profile ? 'webapp' : 'unauthenticated',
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
