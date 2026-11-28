import { z } from 'zod';

// The signed-in user as the services and repositories see it. `auth` makes it (sign-in, restore,
// sign-out); the services receive a `currentUser` read from the composition root and import these
// types and `userIdOf` from here, never `auth` itself.

// Main passes the quotas on to the windows without reading them.
const QuotaSchema = z.record(z.string(), z.unknown());

// The signed-in user, from WhisperAPP's /api/auth/user-by-session and from the stored copy in
// electron-store. A uid that is the text 'undefined' or 'null' (a JavaScript value printed by
// mistake) is refused here, so the repositories can trust every uid they are given.
export const UserProfileSchema = z.object({
    uid: z
        .string()
        .min(1)
        .refine(uid => uid !== 'undefined' && uid !== 'null', { message: 'uid is not a user id' }),
    email: z.string().nullish(),
    displayName: z.string().nullish(),
    plan: z.string().nullish(),
    apiQuota: QuotaSchema.nullish(),
    sttQuota: QuotaSchema.nullish(),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;

/** Who is signed in. The session UUID is what WhisperAPP and the relay accept as the user's key. */
export type CurrentUser = { kind: 'signedOut' } | { kind: 'signedIn'; profile: UserProfile; sessionUuid: string };

/** The `currentUser` dependency a service receives: who is signed in right now. */
export type ReadCurrentUser = () => CurrentUser;

/** The signed-in user's id, or `null` when signed out. */
export const userIdOf = (user: CurrentUser): string | null => (user.kind === 'signedIn' ? user.profile.uid : null);
