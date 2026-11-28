import type Store from 'electron-store';
import { z } from 'zod';
import type { createSessionRepository } from '../db/repositories/session';
import type { createUserRepository } from '../db/repositories/user';
import { errorMessage } from '../logger/errors';
import { logger } from '../logger/logger';
import type { SignInStart } from '../../shared/ipcTypes';

const log = logger.child({ module: 'Auth' });

// ── What WhisperAPP sends (the WhisperAPP repo, src/app/api/auth/) ──────────────────────────────

// Every auth route answers `{ success, data }` or `{ success: false, error }` (no `data`).
const ApiEnvelopeSchema = z.object({
    success: z.boolean().optional(),
    error: z.string().optional(),
    data: z.unknown().optional(),
});

const SessionInitDataSchema = z.object({ session_uuid: z.string().min(1) });

const SessionStatusDataSchema = z.object({ status: z.string() });

// Main passes the quotas on to the windows without reading them.
const QuotaSchema = z.record(z.string(), z.unknown());

// The signed-in user, from /api/auth/user-by-session and from the stored copy in electron-store.
// A uid that is the text 'undefined' or 'null' (a JavaScript value printed by mistake) is refused
// here, so the repositories can trust every uid they are given.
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

/** The user fields a sign-in deep link carries. */
export type DeepLinkUser = { uid: string; email: string; displayName: string };

/** `fetch`, narrowed to the calls `auth` makes, so a test can stand in for WhisperAPP. */
type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type AuthDependencies = {
    /** The `auth-session` electron-store: `sessionUuid` and `userProfile` survive a restart there. */
    store: Pick<Store<Record<string, unknown>>, 'get' | 'set' | 'clear'>;
    apiBaseUrl: string;
    fetch: Fetch;
    /** Opens WhisperAPP's session page in the user's browser. */
    openBrowser: (url: string) => Promise<void>;
    users: Pick<ReturnType<typeof createUserRepository>, 'findOrCreate'>;
    sessions: Pick<ReturnType<typeof createSessionRepository>, 'endAllActiveSessions'>;
};

type UserListener = (user: CurrentUser) => void;

export type Auth = Awaited<ReturnType<typeof startAuth>>;

const signedOut: CurrentUser = { kind: 'signedOut' };

const shortId = (sessionUuid: string) => `${sessionUuid.substring(0, 8)}...`;

/** The signed-in user's id, or `null` when signed out. */
export const userIdOf = (user: CurrentUser): string | null => (user.kind === 'signedIn' ? user.profile.uid : null);

function whisperAppAuth({ apiBaseUrl, fetch }: Pick<AuthDependencies, 'apiBaseUrl' | 'fetch'>) {
    const jsonGet = (url: string) => fetch(url, { method: 'GET', headers: { 'Content-Type': 'application/json' } });

    async function readEnvelope({ response, failure }: { response: Response; failure: string }): Promise<unknown> {
        const envelope = ApiEnvelopeSchema.safeParse(await response.json());
        if (!envelope.success) {
            throw new Error(`${failure}: unexpected response from WhisperAPP (${z.prettifyError(envelope.error)})`);
        }
        if (!response.ok || !envelope.data.success) {
            throw new Error(envelope.data.error || failure);
        }
        return envelope.data.data;
    }

    /** A new sign-in session, which the user completes on WhisperAPP's session page. */
    async function initSession(): Promise<string> {
        const response = await fetch(`${apiBaseUrl}/api/auth/session/init`, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
        if (!response.ok) {
            throw new Error(`Session initialization failed: ${response.status}`);
        }
        const init = ApiEnvelopeSchema.extend({ data: SessionInitDataSchema }).safeParse(await response.json());
        if (!init.success || !init.data.success) {
            throw new Error('Invalid session initialization response');
        }
        return init.data.data.session_uuid;
    }

    /** The profile of the user who signed in on this session, with their plan and quotas; throws when the session is not signed in. */
    async function profileOf(sessionUuid: string): Promise<UserProfile> {
        const statusResponse = await jsonGet(`${apiBaseUrl}/api/auth/session/${sessionUuid}`);
        const status = SessionStatusDataSchema.safeParse(
            await readEnvelope({ response: statusResponse, failure: `HTTP ${statusResponse.status}: Session validation failed` })
        );
        if (!status.success) {
            throw new Error(`Session validation failed: unexpected session status (${z.prettifyError(status.error)})`);
        }
        if (status.data.status !== 'authenticated') {
            throw new Error(`Session status: ${status.data.status}`);
        }

        const profileResponse = await jsonGet(`${apiBaseUrl}/api/auth/user-by-session/${sessionUuid}`);
        const profile = UserProfileSchema.safeParse(
            await readEnvelope({ response: profileResponse, failure: `Failed to fetch user profile: ${profileResponse.status}` })
        );
        if (!profile.success) {
            throw new Error(`Failed to fetch user profile: unexpected profile (${z.prettifyError(profile.error)})`);
        }
        return profile.data;
    }

    return { initSession, profileOf };
}

/**
 * Who is signed in, sign-in from the browser link, sign-out, and a notice when the user changes.
 * Starting restores the stored session, if WhisperAPP still accepts it.
 */
export async function startAuth({ store, apiBaseUrl, fetch, openBrowser, users, sessions }: AuthDependencies) {
    const whisperApp = whisperAppAuth({ apiBaseUrl, fetch });
    let current: CurrentUser = signedOut;
    const listeners = new Set<UserListener>();

    /** Sets who is signed in, and tells the listeners when that is another user (or none). */
    function setCurrent(next: CurrentUser): void {
        const changed = userIdOf(next) !== userIdOf(current);
        current = next;
        if (!changed) return;
        for (const listener of listeners) {
            try {
                listener(next);
            } catch (err) {
                log.error({ err, uid: userIdOf(next) }, 'A user change listener failed');
            }
        }
    }

    function signInAs({ profile, sessionUuid }: { profile: UserProfile; sessionUuid: string }): void {
        log.info({ uid: profile.uid }, 'User signed in');
        try {
            users.findOrCreate(profile);
        } catch (err) {
            // Sign-in goes on without the local row.
            log.error({ err, uid: profile.uid }, 'Failed to sync user to local database');
        }
        store.set('sessionUuid', sessionUuid);
        store.set('userProfile', profile);
        setCurrent({ kind: 'signedIn', profile, sessionUuid });
        // Unfinished sessions stay open for crash recovery; only sign-out ends them.
    }

    /** Step 1 of sign-in: a new WhisperAPP session, opened in the browser. The deep link back calls `completeSignIn`. */
    async function startSignIn(): Promise<SignInStart> {
        try {
            const sessionUuid = await whisperApp.initSession();
            log.info({ sessionUuid: shortId(sessionUuid) }, 'Opening the session page');
            await openBrowser(`${apiBaseUrl}/session/${sessionUuid}`);
            return { success: true, sessionUuid };
        } catch (err) {
            log.error({ err }, 'Failed to start sign-in');
            return { success: false, error: errorMessage(err) };
        }
    }

    /**
     * Step 2 of sign-in, from the deep link: reads the full profile (plan and quotas) from WhisperAPP and
     * stores it. A display name in the link wins over WhisperAPP's. Throws when WhisperAPP refuses the session.
     */
    async function completeSignIn({ sessionUuid, deepLinkUser = null }: { sessionUuid: string; deepLinkUser?: DeepLinkUser | null }): Promise<void> {
        log.info({ sessionUuid: shortId(sessionUuid) }, 'Validating the signed-in session');
        const validated = await whisperApp.profileOf(sessionUuid);
        const profile =
            deepLinkUser && deepLinkUser.uid && deepLinkUser.email
                ? { ...validated, displayName: deepLinkUser.displayName || validated.displayName || 'User' }
                : validated;
        signInAs({ profile, sessionUuid });
    }

    function readStoredSession(): { sessionUuid: string; profile: UserProfile } | null {
        const sessionUuid = z.string().safeParse(store.get('sessionUuid'));
        const storedProfile = store.get('userProfile');
        if (!sessionUuid.success || storedProfile === undefined) return null;
        const profile = UserProfileSchema.safeParse(storedProfile);
        if (!profile.success) {
            log.warn({ issues: z.prettifyError(profile.error) }, 'Ignoring a stored user profile that does not parse');
            return null;
        }
        return { sessionUuid: sessionUuid.data, profile: profile.data };
    }

    async function restoreStoredSession(): Promise<void> {
        const stored = readStoredSession();
        if (!stored) {
            log.info('No stored session found, remaining unauthenticated');
            store.clear();
            return;
        }
        try {
            log.info({ sessionUuid: shortId(stored.sessionUuid), uid: stored.profile.uid }, 'Validating stored session');
            signInAs({ profile: await whisperApp.profileOf(stored.sessionUuid), sessionUuid: stored.sessionUuid });
            log.info({ uid: userIdOf(current) }, 'Restored session from storage');
        } catch (error) {
            log.info({ error: errorMessage(error) }, 'Stored session invalid, clearing');
            store.clear();
        }
    }

    /** Ends the user's open sessions, then forgets the user here and in the store. */
    async function signOut(): Promise<void> {
        try {
            sessions.endAllActiveSessions({ userId: userIdOf(current) });
            if (current.kind === 'signedIn') log.info({ uid: current.profile.uid }, 'Clearing user data for logged-out user');
            store.clear();
            setCurrent(signedOut);
            log.info('User sign-out completed');
        } catch (err) {
            log.error({ err }, 'Error signing out');
        }
    }

    await restoreStoredSession();

    return {
        currentUser: (): CurrentUser => current,
        startSignIn,
        completeSignIn,
        signOut,
        /** Calls `listener` with the new user each time another user signs in, or the user signs out. */
        subscribe: (listener: UserListener): void => {
            listeners.add(listener);
        },
        unsubscribe: (listener: UserListener): void => {
            listeners.delete(listener);
        },
    };
}
