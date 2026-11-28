// A stand-in for WhisperAPP's sign-in routes (the WhisperAPP repo, src/app/api/auth/), behind a
// `fetch` the app's `auth` takes instead of the global one. It answers the way WhisperAPP does:
// `{ success, data }`, or `{ success: false, error }` with an error status.
//
// A test drives the browser side with `signInInBrowser` (the user finishes sign-in on the session
// page) and `expire` (the session ends on WhisperAPP's side).

export type FakeProfile = {
    uid: string;
    email?: string;
    displayName?: string;
    plan?: string;
    apiQuota?: Record<string, unknown>;
    sttQuota?: Record<string, unknown>;
};

type FakeSession = { status: 'pending' | 'authenticated' | 'expired'; profile: FakeProfile | null };

export type FakeWhisperApp = {
    baseUrl: string;
    fetch: (input: string, init?: RequestInit) => Promise<Response>;
    /** Every request the app made, as `METHOD path`. */
    requests: string[];
    signInInBrowser: ({ sessionUuid, profile }: { sessionUuid: string; profile: FakeProfile }) => void;
    expire: ({ sessionUuid }: { sessionUuid: string }) => void;
    /** The next answer to `path` is this body instead, for a response WhisperAPP should never send. */
    answerOnceWith: ({ path, body }: { path: string; body: unknown }) => void;
};

const json = ({ status, body }: { status: number; body: unknown }) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function createFakeWhisperApp(): FakeWhisperApp {
    const baseUrl = 'https://whisper-app.test';
    const sessions = new Map<string, FakeSession>();
    const overrides = new Map<string, unknown>();
    const requests: string[] = [];
    let created = 0;

    const sessionOr404 = (sessionUuid: string) => sessions.get(sessionUuid) ?? null;

    const answer = ({ method, path }: { method: string; path: string }): Response => {
        const override = overrides.get(path);
        if (override !== undefined) {
            overrides.delete(path);
            return json({ status: 200, body: override });
        }

        if (method === 'POST' && path === '/api/auth/session/init') {
            created += 1;
            const sessionUuid = `session-${created}-0000-0000`;
            sessions.set(sessionUuid, { status: 'pending', profile: null });
            return json({ status: 200, body: { success: true, data: { session_uuid: sessionUuid } } });
        }

        const status = /^\/api\/auth\/session\/([^/]+)$/.exec(path);
        if (method === 'GET' && status?.[1]) {
            const session = sessionOr404(status[1]);
            if (!session) return json({ status: 404, body: { success: false, error: 'Session not found' } });
            return json({ status: 200, body: { success: true, data: { status: session.status } } });
        }

        const user = /^\/api\/auth\/user-by-session\/([^/]+)$/.exec(path);
        if (method === 'GET' && user?.[1]) {
            const session = sessionOr404(user[1]);
            if (!session?.profile || session.status !== 'authenticated') {
                return json({ status: 401, body: { success: false, error: 'Session not authenticated' } });
            }
            return json({ status: 200, body: { success: true, data: session.profile } });
        }

        return json({ status: 404, body: { success: false, error: 'Not found' } });
    };

    return {
        baseUrl,
        requests,
        fetch: async (input, init) => {
            const url = new URL(input);
            const method = init?.method ?? 'GET';
            requests.push(`${method} ${url.pathname}`);
            if (url.origin !== baseUrl) throw new TypeError(`fetch failed: ${url.origin} is not WhisperAPP`);
            return answer({ method, path: url.pathname });
        },
        signInInBrowser: ({ sessionUuid, profile }) => {
            sessions.set(sessionUuid, { status: 'authenticated', profile });
        },
        expire: ({ sessionUuid }) => {
            const session = sessions.get(sessionUuid);
            if (session) session.status = 'expired';
        },
        answerOnceWith: ({ path, body }) => {
            overrides.set(path, body);
        },
    };
}
