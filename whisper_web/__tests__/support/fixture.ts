// The dashboard's fake data, with fixed values, and the fake of the desktop app's `/api/...` that serves it.
// One module feeds the MSW page tests (`desktop.ts`) and the screenshot script, which answers `/api/...` from
// `answerApi` through Playwright's request routing. Nothing here imports MSW, Vitest or the browser, and nothing
// is random, so two runs of the script draw the same pages. What a route answers is typed from the route, so a
// fake that drifts from the server fails at type-check.
//
// The script loads this file with Node's type stripping: only `sessionId` is a runtime import, and the rest are
// type imports.
import type { InferResponseType } from 'hono/client';
import type { client } from '../../lib/api/client';
import type { PromptPreset, Session, SessionDetails, SessionPage } from '../../lib/api/types';
import { SessionIdSchema } from '../../../src/shared/sessionId';

// Each answer's body, read off its route by status.
type AuthStatus = InferResponseType<typeof client.api.auth.status.$get, 200 | 500>;
type Profile = InferResponseType<typeof client.api.user.profile.$get, 200>;
type ProfileMissing = InferResponseType<typeof client.api.user.profile.$get, 404>;
type Presets = InferResponseType<typeof client.api.presets.$get, 200>;
type PresetUpdate = InferResponseType<(typeof client.api.presets)[':id']['$put'], 200 | 500>;
type Stats = InferResponseType<typeof client.api.conversations.stats.$get, 200>;
type Details = InferResponseType<(typeof client.api.conversations)[':session_id']['$get'], 200 | 404>;
type Rename = InferResponseType<(typeof client.api.conversations)[':session_id']['$put'], 200 | 400>;
type Delete = InferResponseType<(typeof client.api.conversations)[':session_id']['$delete'], 200>;

/** The row `GET /api/user/profile` returns: the SQLite user, plus the plan the desktop got from WhisperAPP. */
export type DesktopUser = Omit<Extract<Profile, { auto_update_enabled: unknown }>, 'plan' | 'apiQuota'> & { plan?: string };

export type FixtureState = {
    /** `electron`: the page is served by the desktop app. `web`: a plain page server, where `/api/auth/status` answers 404. */
    mode: 'electron' | 'web';
    /** `null`: the desktop has no signed-in user, and `/api/user/profile` answers 404. */
    user: DesktopUser | null;
    presets: PromptPreset[];
    sessions: Session[];
    /** What `GET /api/conversations/:sessionId` returns, by session id; a missing id answers 404. */
    details: Record<string, SessionDetails>;
    /** What `/api/conversations/stats` counts from the sessions' user messages. */
    userQuestionCount: number;
};

/** 2026-01-15T12:00:00Z, the instant the screenshot script freezes the page's clock at. */
export const FIXTURE_NOW = 1_768_478_400;

const FIXTURE_UID = 'dev_user';

const fixtureUser = (): DesktopUser => ({
    uid: FIXTURE_UID,
    display_name: 'Dev User',
    email: 'dev@example.com',
    created_at: FIXTURE_NOW - 86_400,
    auto_update_enabled: 1,
});

const fixturePresets = (): PromptPreset[] => [
    {
        id: 'preset-1',
        uid: FIXTURE_UID,
        title: 'Brainstorm',
        prompt: 'You are a creative assistant',
        append_text: '',
        is_default: 1,
        created_at: FIXTURE_NOW - 5000,
        sync_state: 'clean',
    },
    {
        id: 'preset-2',
        uid: FIXTURE_UID,
        title: 'Summarize',
        prompt: 'Summarize the following content',
        append_text: '',
        is_default: 0,
        created_at: FIXTURE_NOW - 4500,
        sync_state: 'clean',
    },
    {
        id: 'preset-3',
        uid: FIXTURE_UID,
        title: 'Code Review',
        prompt: 'Review the code and suggest improvements',
        append_text: 'Focus on performance',
        is_default: 0,
        created_at: FIXTURE_NOW - 4000,
        sync_state: 'clean',
    },
];

const MEETING_TITLES = ['Product Roadmap Review', 'Sprint Planning Session', 'Client Presentation Prep', 'Bug Triage Meeting', 'Design System Discussion'];
const QUESTION_TITLES = ['API Integration Help', 'Database Optimization', 'UI Component Design', 'Testing Strategy', 'Deployment Process'];

const sessionTitle = ({ i, isListen }: { i: number; isListen: boolean }): string => {
    if (i > 16) return (isListen ? MEETING_TITLES : QUESTION_TITLES)[(i - 17) % 5] ?? '';
    return isListen ? `Team Sync #${i / 2}` : `Question #${i}`;
};

/** Five questions and five answers, ten seconds apart. */
const aiMessages = ({ sessionIndex, sessionId, startTime }: { sessionIndex: number; sessionId: Session['id']; startTime: number }) => {
    const message = ({ n, role, content }: { n: number; role: 'user' | 'assistant'; content: string }) => {
        const sentAt = startTime + n * 10 + (role === 'user' ? 0 : 10);
        return {
            id: `ai-${sessionIndex}-${sentAt}`,
            session_id: sessionId,
            sent_at: sentAt,
            role,
            content,
            tokens: null,
            model: null,
            created_at: sentAt,
            sync_state: 'clean',
        };
    };
    const numbers = [1, 2, 3, 4, 5];
    return [
        ...numbers.map(n => message({ n, role: 'user', content: `How do I structure feature ${n}?` })),
        ...numbers.map(n => message({ n, role: 'assistant', content: 'Consider splitting into small components and testing them independently.' })),
    ];
};

/** Sessions 1-26, one an hour apart going back from `FIXTURE_NOW`: the even ones are meetings, the odd ones questions. */
const fixtureSessions = () => {
    const sessions: Session[] = [];
    const details: Record<string, SessionDetails> = {};
    for (let i = 1; i <= 26; i++) {
        const isListen = i % 2 === 0;
        const early = i <= 16;
        const start = FIXTURE_NOW - i * 3600;
        const id = SessionIdSchema.parse(`sess-${i}`);
        const session: Session = {
            id,
            uid: FIXTURE_UID,
            title: sessionTitle({ i, isListen }),
            session_type: isListen ? 'listen' : 'ask',
            started_at: start,
            // A meeting lasts 30 to 59 minutes, spread by the session number instead of by chance.
            ended_at: isListen ? start + 1800 + ((i * 617) % 1800) : null,
            sync_state: 'clean',
            updated_at: start + 60,
        };
        sessions.push(session);

        const transcript = ({ n, speaker, text }: { n: number; speaker: 'me' | 'them'; text: string }) => ({
            id: `tr-${i}-${n}`,
            session_id: id,
            start_at: start + (n - 1) * 120,
            end_at: start + (n - 1) * 120 + 60,
            speaker,
            lang: null,
            text,
            created_at: start + (n - 1) * 120 + 61,
            sync_state: 'clean',
        });
        details[id] = {
            session,
            transcripts: isListen
                ? [
                      transcript({ n: 1, speaker: 'me', text: early ? `Opening remarks for meeting ${i}` : getMeetingTranscript({ i }) }),
                      transcript({ n: 2, speaker: 'them', text: early ? 'Discussion about roadmap and priorities' : getMeetingDiscussion({ i }) }),
                      transcript({
                          n: 3,
                          speaker: 'me',
                          text: early ? 'Following up on the key points from last meeting' : getMeetingTranscript2({ i }),
                      }),
                      transcript({ n: 4, speaker: 'them', text: early ? 'Good progress made on the deliverables' : getMeetingDiscussion2({ i }) }),
                      transcript({ n: 5, speaker: 'me', text: early ? "Let's schedule the next follow-up session" : getMeetingTranscript3({ i }) }),
                  ]
                : [],
            ai_messages: isListen ? [] : aiMessages({ sessionIndex: i, sessionId: id, startTime: start }),
            summary: isListen
                ? {
                      session_id: id,
                      generated_at: start + 200,
                      model: null,
                      tokens_used: null,
                      text: early ? `Summary for meeting ${i}` : getMeetingSummaryText({ i }),
                      tldr: early ? `Meeting ${i} covered roadmap and tasks` : getMeetingTLDR({ i }),
                      bullet_json: early ? JSON.stringify(['Roadmap updates', 'Action items assigned', 'Deadlines discussed']) : getMeetingBullets({ i }),
                      action_json: early ? JSON.stringify(['Prepare Q3 plan', 'Follow up with stakeholders']) : getMeetingActions({ i }),
                      updated_at: start + 210,
                      sync_state: 'clean',
                  }
                : null,
            insights: null,
        };
    }
    return { sessions, details };
};

/** The desktop the screenshots start from: one user, three presets and 26 sessions with their details. */
export const fixtureState = (): FixtureState => {
    const { sessions, details } = fixtureSessions();
    const userQuestionCount = Object.values(details).reduce((sum, d) => sum + d.ai_messages.filter(m => m.role === 'user').length, 0);
    return { mode: 'electron', user: fixtureUser(), presets: fixturePresets(), sessions, details, userQuestionCount };
};

/** What the dashboard keeps in `localStorage` for the fixture's user. */
export const fixtureStoredUser = () => ({ uid: FIXTURE_UID, display_name: 'Dev User', email: 'dev@example.com' });

// The fake of the desktop's API

export type ApiRequest = { method: string; url: URL; body: unknown };
/** What the fake answers: a route's JSON body, or the text a plain page server sends for a route it lacks. */
export type ApiAnswer =
    | { status: number; json: AuthStatus | Profile | ProfileMissing | Presets | PresetUpdate | SessionPage | Stats | Details | Rename | Delete }
    | { status: number; text: string };

/** The API's paging: `limit` 1-50 (default 10), `offset` from 0, `nextOffset` null on the last page. */
const page = ({ sessions, url }: { sessions: Session[]; url: URL }): SessionPage => {
    const limit = Math.max(1, Math.min(parseInt(url.searchParams.get('limit') || '10', 10), 50));
    const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10));
    const items = sessions.slice(offset, offset + limit);
    return {
        items,
        nextOffset: offset + items.length < sessions.length ? offset + items.length : null,
        total: sessions.length,
    };
};

const isTitleBody = (body: unknown): body is { title: string } =>
    typeof body === 'object' && body !== null && 'title' in body && typeof body.title === 'string';

const isPresetBody = (body: unknown): body is { title?: string; prompt?: string; append_text?: string } =>
    typeof body === 'object' && body !== null && !Array.isArray(body);

/**
 * The answer the desktop's API gives `request` over `state`, or `undefined` for a request the API does not have.
 * A PUT or DELETE changes `state`. `now` closes the sessions that are still open when it adds up the meeting time.
 */
export const answerApi = ({ state, request, now }: { state: FixtureState; request: ApiRequest; now: number }): ApiAnswer | undefined => {
    const { method, url, body } = request;
    const path = url.pathname.replace(/\/+$/, '');
    const ofType = (type: 'listen' | 'ask') => state.sessions.filter(s => s.session_type === type);

    if (method === 'GET' && path === '/api/auth/status') {
        // The signed-in check the pages make to tell the desktop app from a plain browser: 500 when no one is signed in.
        if (state.mode === 'web') return { status: 404, text: 'Not Found' };
        if (!state.user) return { status: 500, json: { error: 'Default user not initialized' } satisfies AuthStatus };
        return { status: 200, json: { authenticated: true, user: { id: state.user.uid, name: state.user.display_name } } satisfies AuthStatus };
    }

    if (method === 'GET' && path === '/api/user/profile') {
        if (!state.user) {
            return {
                status: 404,
                json: {
                    error: 'User not found',
                    details: 'User profile not found in local database. Authentication may be required.',
                } satisfies ProfileMissing,
            };
        }
        const profile: Profile = state.user;
        return { status: 200, json: profile };
    }

    if (method === 'GET' && path === '/api/presets') return { status: 200, json: state.presets satisfies Presets };

    if (method === 'PUT' && path.startsWith('/api/presets/')) {
        const preset = state.presets.find(p => p.id === path.slice('/api/presets/'.length));
        if (!isPresetBody(body)) return { status: 500, json: { error: 'Failed to update preset' } satisfies PresetUpdate };
        if (preset) {
            if (body.title !== undefined) preset.title = body.title;
            if (body.prompt !== undefined) preset.prompt = body.prompt;
            if (body.append_text !== undefined) preset.append_text = body.append_text;
        }
        return { status: 200, json: { message: 'Preset updated successfully' } satisfies PresetUpdate };
    }

    if (method === 'GET' && path === '/api/conversations/meetings') return { status: 200, json: page({ sessions: ofType('listen'), url }) };

    if (method === 'GET' && path === '/api/conversations/questions') return { status: 200, json: page({ sessions: ofType('ask'), url }) };

    if (method === 'GET' && path === '/api/conversations/stats') {
        const totalMeetingSeconds = ofType('listen').reduce((sum, s) => sum + Math.max(0, (s.ended_at || now) - (s.started_at ?? 0)), 0);
        const stats: Stats = { totalMeetingSeconds, totalQuestions: state.userQuestionCount };
        return { status: 200, json: stats };
    }

    // Title search; the summary scopes match every session, as the fixture has no summary index.
    if (method === 'GET' && path === '/api/conversations/search/page') {
        const q = (url.searchParams.get('q') || '').toLowerCase();
        const scope = url.searchParams.get('scope') || 'title';
        const matches = state.sessions.filter(s => scope !== 'title' || (s.title || '').toLowerCase().includes(q));
        return { status: 200, json: page({ sessions: matches, url }) };
    }

    const sessionId = /^\/api\/conversations\/([^/]+)$/.exec(path)?.[1];
    if (sessionId !== undefined) {
        if (method === 'GET') {
            const details = state.details[sessionId];
            if (!details) return { status: 404, json: { error: 'Session not found' } satisfies Details };
            return { status: 200, json: details satisfies Details };
        }
        if (method === 'PUT') {
            if (!isTitleBody(body) || !body.title) return { status: 400, json: { error: 'title is required' } satisfies Rename };
            const session = state.sessions.find(s => s.id === sessionId);
            if (session) session.title = body.title;
            return { status: 200, json: { changes: session ? 1 : 0 } satisfies Rename };
        }
        if (method === 'DELETE') {
            state.sessions = state.sessions.filter(s => s.id !== sessionId);
            return { status: 200, json: { message: 'Session deleted successfully' } satisfies Delete };
        }
    }

    return undefined;
};

// Meeting texts for sessions 17-26, five of each kept in turn

function getMeetingTranscript({ i }: { i: number }): string {
    const transcripts = [
        'Opening remarks for product roadmap review',
        'Starting sprint planning discussion',
        'Beginning client presentation preparation',
        'Initiating bug triage process',
        'Starting design system conversation',
    ];
    return transcripts[(i - 17) % 5] ?? '';
}

function getMeetingDiscussion({ i }: { i: number }): string {
    const discussions = [
        'Reviewing upcoming product features and timelines',
        'Planning tasks for the next development sprint',
        'Coordinating presentation materials and talking points',
        'Categorizing and prioritizing reported issues',
        'Discussing component library updates and guidelines',
    ];
    return discussions[(i - 17) % 5] ?? '';
}

function getMeetingSummaryText({ i }: { i: number }): string {
    const summaries = [
        'Product roadmap review covered Q4 features and strategic priorities. Team discussed upcoming product launches, feature prioritization, and resource allocation for the next quarter. Key decisions were made about timeline adjustments and dependency management.',
        'Sprint planning established goals and task assignments for next iteration. Development team reviewed backlog items, estimated story points, and allocated tasks based on team capacity and expertise. Sprint goals were clearly defined with measurable outcomes.',
        'Client presentation prep aligned on messaging and deliverables. Marketing and product teams collaborated on presentation structure, key talking points, and visual materials. Timeline for delivery and follow-up actions were established.',
        'Bug triage identified critical issues and assigned ownership. Development team categorized reported bugs by severity, assigned responsible developers, and established priority order for resolution. Root cause analysis was initiated for high-impact issues.',
        'Design system discussion established new component standards. Design and development teams reviewed component library updates, established migration strategy, and created implementation guidelines for consistent UI across the application.',
    ];
    return summaries[(i - 17) % 5] ?? '';
}

function getMeetingTLDR({ i }: { i: number }): string {
    const tldrs = [
        'Q4 roadmap finalized with feature priorities, timeline adjustments, and resource allocation decisions',
        'Sprint goals established with task assignments, story point estimates, and capacity planning',
        'Client presentation structure completed with messaging alignment and delivery timeline',
        'Bug triage completed with severity categorization and developer assignments',
        'Design system standards established with migration strategy and implementation guidelines',
    ];
    return tldrs[(i - 17) % 5] ?? '';
}

function getMeetingBullets({ i }: { i: number }): string {
    const bullets = [
        [
            'Q4 feature priorities established with stakeholder input',
            'Timeline adjusted to accommodate key dependencies',
            'Resource allocation reviewed and approved',
            'Risk mitigation strategies discussed in detail',
            'Stakeholder communication plan outlined',
        ],
        [
            'Sprint backlog items estimated using planning poker',
            'Task assignments distributed based on team expertise',
            'Team capacity calculated including time off',
            'Sprint goals defined with measurable success metrics',
            'Daily standup schedule confirmed for the week',
        ],
        [
            'Presentation structure finalized with executive approval',
            'Key messaging points aligned across all slides',
            'Visual materials gathered from design team',
            'Q&A preparation initiated with common questions',
            'Delivery timeline established with buffer time',
        ],
        [
            'Bug severity levels assigned using standard criteria',
            'Critical path issues identified for immediate focus',
            'Developer ownership established with backup assignments',
            'Priority matrix created for transparent decision making',
            'Resolution timeline set with realistic deadlines',
        ],
        [
            'Component library audit completed with usage statistics',
            'Migration strategy defined with phased rollout',
            'Implementation guidelines created for consistency',
            'Team training plan outlined with hands-on sessions',
            'Deprecation timeline established for legacy components',
        ],
    ];
    return JSON.stringify(bullets[(i - 17) % 5]);
}

function getMeetingActions({ i }: { i: number }): string {
    const actions = [
        [
            'Schedule quarterly roadmap review with key stakeholders next week',
            'Update project timeline in project management tool by Friday',
            'Prepare detailed implementation plans for Q4 features',
            'Identify and schedule dependency meetings with external teams',
            'Create comprehensive risk mitigation action plan',
        ],
        [
            'Create detailed task breakdown for each sprint item with acceptance criteria',
            'Set team capacity limits and allocate 20% buffer time',
            'Schedule daily standup meetings at 9 AM for the sprint',
            'Set up sprint tracking dashboard with burndown charts',
            'Prepare sprint retrospective agenda with improvement focus',
        ],
        [
            'Finalize presentation deck with final edits and executive approval',
            'Schedule presentation practice session with team next Monday',
            'Prepare comprehensive Q&A response document with sources',
            'Coordinate with design team for final visual enhancements',
            'Set up presentation delivery logistics and backup plans',
        ],
        [
            'Fix critical authentication bugs by end of week with priority',
            'Update bug tracking system with new priorities and timelines',
            'Communicate status updates to affected users via email',
            'Schedule code review for bug fixes with security team',
            'Create regression testing checklist for authentication flows',
        ],
        [
            'Update component library with new design system standards',
            'Schedule team training sessions on new guidelines next month',
            'Migrate high-priority components to new standards first',
            'Create migration documentation with code examples',
            'Set up component usage monitoring and compliance tracking',
        ],
    ];
    return JSON.stringify(actions[(i - 17) % 5]);
}

function getMeetingDiscussion2({ i }: { i: number }): string {
    const discussions = [
        'The Q4 features look solid, but we need to ensure proper testing coverage before release',
        'Sprint capacity looks good, but we should allocate time for technical debt and refactoring',
        'The presentation structure is clear, but we need more compelling visuals and data points',
        'Most bugs are in the authentication flow, should prioritize those for security reasons',
        'The new design system will require updating 50+ components across the entire application',
    ];
    return discussions[(i - 17) % 5] ?? '';
}

function getMeetingTranscript2({ i }: { i: number }): string {
    const transcripts = [
        'Following up on the Q4 roadmap priorities we discussed last time',
        'Reviewing the sprint backlog and task assignments for this iteration',
        'Going over the client presentation deck and key messaging points',
        'Prioritizing the critical bugs that need immediate developer attention',
        'Discussing the component library migration strategy and timeline',
    ];
    return transcripts[(i - 17) % 5] ?? '';
}

function getMeetingTranscript3({ i }: { i: number }): string {
    const transcripts = [
        'Let me know if you need any additional resources or support for the roadmap execution',
        "I'll send out the sprint planning notes and task breakdown by end of day",
        "Let's schedule a dry run for the client presentation next Tuesday morning",
        "I'll create tickets for the high-priority bugs we identified in the triage session",
        "I'll prepare the migration documentation and component usage guidelines for the team",
    ];
    return transcripts[(i - 17) % 5] ?? '';
}
