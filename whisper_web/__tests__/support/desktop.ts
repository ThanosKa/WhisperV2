import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { InferResponseType } from 'hono/client';
import type { client } from '@/lib/api/client';
import type { Session, SessionDetails } from '@/lib/api/types';
import { SessionIdSchema } from '../../../src/shared/sessionId';

// A fake of the desktop app's dashboard API (`src/main/webStack/`), at the page's own origin. Each route
// answers the way that API does, from an in-memory desktop that a test sets up with `desktop.*` before it
// renders a page. What a route answers is typed from the route, so a fake that drifts from the server fails
// at type-check.

/** The row `GET /api/user/profile` returns: the SQLite user, plus the plan the desktop got from WhisperAPP. */
export type DesktopUser = Omit<Extract<Profile, { auto_update_enabled: unknown }>, 'plan' | 'apiQuota'> & { plan?: string };

type Profile = InferResponseType<typeof client.api.user.profile.$get, 200>;
type Page = InferResponseType<typeof client.api.conversations.meetings.$get, 200>;
type Stats = InferResponseType<typeof client.api.conversations.stats.$get, 200>;

type DesktopState = {
    /** `electron`: the page is served by the desktop app. `web`: a plain page server, where `/api/...` answers 404. */
    mode: 'electron' | 'web';
    /** `null`: the desktop has no signed-in user, and `/api/user/profile` answers 404. */
    user: DesktopUser | null;
    sessions: Session[];
    /** What `GET /api/conversations/:sessionId` returns, by session id; a missing id answers 404. */
    details: Record<string, SessionDetails>;
    /** What `/api/conversations/stats` counts from the sessions' user messages. */
    userQuestionCount: number;
};

const NOW = Math.floor(Date.now() / 1000);

export const makeUser = (fields: Partial<DesktopUser> = {}): DesktopUser => ({
    uid: 'user-1',
    display_name: 'Test User',
    email: 'test@example.com',
    created_at: NOW - 86_400,
    auto_update_enabled: 1,
    ...fields,
});

export const makeMeeting = ({ id, title, minutes = 30, hoursAgo = 1 }: { id: string; title: string; minutes?: number; hoursAgo?: number }): Session => {
    const startedAt = NOW - hoursAgo * 3600;
    return {
        id: SessionIdSchema.parse(id),
        uid: 'user-1',
        title,
        session_type: 'listen',
        started_at: startedAt,
        ended_at: startedAt + minutes * 60,
        sync_state: 'clean',
        updated_at: startedAt + minutes * 60,
    };
};

export const makeQuestion = ({ id, title, hoursAgo = 1 }: { id: string; title: string; hoursAgo?: number }): Session => ({
    id: SessionIdSchema.parse(id),
    uid: 'user-1',
    title,
    session_type: 'ask',
    started_at: NOW - hoursAgo * 3600,
    ended_at: null,
    sync_state: 'clean',
    updated_at: NOW - hoursAgo * 3600,
});

const initialState = (): DesktopState => ({
    mode: 'electron',
    user: makeUser(),
    sessions: [],
    details: {},
    userQuestionCount: 0,
});

/** The fake desktop's data. Tests change it before rendering; it is reset after each test. */
export const desktop: DesktopState = initialState();

export const resetDesktop = () => {
    Object.assign(desktop, initialState());
};

/** The API's paging: `limit` 1-50 (default 10), `offset` from 0, `nextOffset` null on the last page. */
const page = ({ sessions, url }: { sessions: Session[]; url: URL }): Page => {
    const limit = Math.max(1, Math.min(parseInt(url.searchParams.get('limit') || '10', 10), 50));
    const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10));
    const items = sessions.slice(offset, offset + limit);
    return {
        items,
        nextOffset: offset + items.length < sessions.length ? offset + items.length : null,
        total: sessions.length,
    };
};

const ofType = (type: 'listen' | 'ask') => desktop.sessions.filter(s => s.session_type === type);

const api = (path: string) => path;

const isTitleBody = (body: unknown): body is { title: string } =>
    typeof body === 'object' && body !== null && 'title' in body && typeof body.title === 'string';

export const handlers = [
    /** The signed-in check the pages make to tell the desktop app from a plain browser: 500 when no one is signed in. */
    http.get(api('/api/auth/status'), () => {
        if (desktop.mode === 'web') return new HttpResponse('Not Found', { status: 404 });
        if (!desktop.user) return HttpResponse.json({ error: 'Default user not initialized' }, { status: 500 });
        return HttpResponse.json({ authenticated: true, user: { id: desktop.user.uid, name: desktop.user.display_name } });
    }),

    http.get(api('/api/user/profile'), () => {
        if (!desktop.user) {
            return HttpResponse.json(
                { error: 'User not found', details: 'User profile not found in local database. Authentication may be required.' },
                { status: 404 }
            );
        }
        const profile: Profile = desktop.user;
        return HttpResponse.json(profile);
    }),

    http.get(api('/api/conversations/meetings'), ({ request }) => HttpResponse.json(page({ sessions: ofType('listen'), url: new URL(request.url) }))),

    http.get(api('/api/conversations/questions'), ({ request }) => HttpResponse.json(page({ sessions: ofType('ask'), url: new URL(request.url) }))),

    http.get(api('/api/conversations/stats'), () => {
        const totalMeetingSeconds = ofType('listen').reduce((sum, s) => sum + Math.max(0, (s.ended_at || NOW) - (s.started_at ?? 0)), 0);
        const stats: Stats = { totalMeetingSeconds, totalQuestions: desktop.userQuestionCount };
        return HttpResponse.json(stats);
    }),

    /** Title search; the summary scopes match every session, as the test sessions have no summary index. */
    http.get(api('/api/conversations/search/page'), ({ request }) => {
        const url = new URL(request.url);
        const q = (url.searchParams.get('q') || '').toLowerCase();
        const scope = url.searchParams.get('scope') || 'title';
        const matches = desktop.sessions.filter(s => scope !== 'title' || (s.title || '').toLowerCase().includes(q));
        return HttpResponse.json(page({ sessions: matches, url }));
    }),

    http.get(api('/api/conversations/:sessionId'), ({ params }) => {
        const details = typeof params.sessionId === 'string' ? desktop.details[params.sessionId] : undefined;
        if (!details) {
            return HttpResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        return HttpResponse.json(details);
    }),

    http.put(api('/api/conversations/:sessionId'), async ({ params, request }) => {
        const body: unknown = await request.json();
        if (!isTitleBody(body) || !body.title) {
            return HttpResponse.json({ error: 'title is required' }, { status: 400 });
        }
        const session = desktop.sessions.find(s => s.id === params.sessionId);
        if (session) {
            session.title = body.title;
        }
        return HttpResponse.json({ changes: session ? 1 : 0 });
    }),

    http.delete(api('/api/conversations/:sessionId'), ({ params }) => {
        desktop.sessions = desktop.sessions.filter(s => s.id !== params.sessionId);
        return HttpResponse.json({ message: 'Session deleted successfully' });
    }),
];

export const server = setupServer(...handlers);

/** Holds every answer from `path` on the desktop API until the test ends, so the page stays loading. */
export const holdApi = (path: string) => http.get(api(path), () => delay('infinite'));

/** Every request the page sent during the test, as `METHOD URL`. */
export const sentRequests: string[] = [];
server.events.on('request:start', ({ request }) => {
    sentRequests.push(`${request.method} ${request.url}`);
});
