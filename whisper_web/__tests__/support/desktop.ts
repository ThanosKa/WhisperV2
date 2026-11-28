import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { Session } from '@/lib/api/types';
import { SessionIdSchema } from '../../../src/shared/sessionId';
import { answerApi, type DesktopUser, type FixtureState } from './fixture';

// A fake of the desktop app's dashboard API (`src/main/webStack/`), at the page's own origin. It answers from an
// in-memory desktop that a test sets up with `desktop.*` before it renders a page, through the fixture module's
// `answerApi`, which the screenshot script uses too. A test starts from an empty desktop with one signed-in user
// and sets the sessions it needs; `fixtureState()` is the full fixed dataset.

export type { DesktopUser };

type DesktopState = FixtureState;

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
    presets: [],
    sessions: [],
    details: {},
    userQuestionCount: 0,
});

/** The fake desktop's data. Tests change it before rendering; it is reset after each test. */
export const desktop: DesktopState = initialState();

export const resetDesktop = () => {
    Object.assign(desktop, initialState());
};

const api = (path: string) => path;

/** Every `/api/...` request goes to the fixture's fake of the desktop's API; one it does not have is left unhandled, and fails the test. */
export const handlers = [
    http.all(api('/api/*'), async ({ request }) => {
        const body: unknown = await request.json().catch(() => undefined);
        const answer = answerApi({ state: desktop, request: { method: request.method, url: new URL(request.url), body }, now: NOW });
        if (!answer) return undefined;
        return 'text' in answer ? new HttpResponse(answer.text, { status: answer.status }) : Response.json(answer.json, { status: answer.status });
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
