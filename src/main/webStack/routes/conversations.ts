import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { SessionIdSchema, type SessionId } from '../../../shared/sessionId';
import { nowSeconds } from '../../db/nowSeconds';
import type { SessionRow } from '../../db/repositories/session';
import { answerOrFail } from '../answerOrFail';
import type { DesktopData, WebAppDependencies } from '../desktopData';
import { PageQuerySchema, paged, userHeader } from '../inputs';

const SessionParamSchema = z.object({ session_id: SessionIdSchema });

const CreateBodySchema = z.looseObject({ title: z.string().optional() }).nullish();

const RenameBodySchema = z.looseObject({ title: z.string().min(1) });

const SearchQuerySchema = z.object({ q: z.string().optional() }).transform(({ q }) => ({ q: (q || '').trim() }));

/** Where the paged search looks: titles (the default), the meetings' summaries, or both. Any other text searches titles, as before. */
const SearchScopeSchema = z
    .string()
    .optional()
    .transform(scope => (scope || 'title').trim().toLowerCase())
    .pipe(z.enum(['title', 'summary', 'all']).catch('title'));

const SearchPageQuerySchema = PageQuerySchema.extend({ q: z.string().optional(), scope: SearchScopeSchema }).transform(query => ({
    ...query,
    q: (query.q || '').trim().toLowerCase(),
}));

const includesText = ({ text, needle }: { text: string | null; needle: string }) => (text || '').toLowerCase().includes(needle);

export function conversationRoutes({
    data,
    repositories,
    currentUserId,
    log,
}: { data: DesktopData } & Pick<WebAppDependencies, 'repositories' | 'currentUserId' | 'log'>) {
    // A session whose details fail to load counts as one without details, as before.
    const detailsOrNull = (sessionId: SessionId) => {
        try {
            return data.sessionDetails(sessionId);
        } catch (err) {
            log.warn({ err, sessionId }, 'Failed to load session details');
            return null;
        }
    };

    /** The meetings whose summary tl;dr or text holds `needle`. */
    const summaryMatches = ({ sessions, needle }: { sessions: SessionRow[]; needle: string }) =>
        new Set(
            sessions
                .filter(s => s.session_type === 'listen')
                .filter(s => {
                    const summary = detailsOrNull(s.id)?.summary;
                    return !!summary && (includesText({ text: summary.tldr, needle }) || includesText({ text: summary.text, needle }));
                })
                .map(s => s.id)
        );

    const ofType = (type: 'listen' | 'ask') => data.sessions().filter(s => s.session_type === type);

    return (
        new Hono()
            .get('/', userHeader, c =>
                answerOrFail({
                    log,
                    message: 'Failed to get sessions',
                    context: c.req.valid('header'),
                    run: () => c.json(data.sessions(), 200),
                    fail: () => c.json({ error: 'Failed to retrieve sessions' }, 500),
                })
            )
            .get('/meetings', userHeader, zValidator('query', PageQuerySchema), c =>
                answerOrFail({
                    log,
                    message: 'Failed to get meetings',
                    context: c.req.valid('header'),
                    run: () => c.json(paged({ items: ofType('listen'), ...c.req.valid('query') }), 200),
                    fail: () => c.json({ error: 'Failed to retrieve meetings' }, 500),
                })
            )
            .get('/questions', userHeader, zValidator('query', PageQuerySchema), c =>
                answerOrFail({
                    log,
                    message: 'Failed to get questions',
                    context: c.req.valid('header'),
                    run: () => c.json(paged({ items: ofType('ask'), ...c.req.valid('query') }), 200),
                    fail: () => c.json({ error: 'Failed to retrieve questions' }, 500),
                })
            )
            .post(
                '/',
                userHeader,
                zValidator('json', CreateBodySchema, (result, c) => {
                    if (!result.success) return c.json({ error: 'Failed to create session' }, 500);
                }),
                c =>
                    answerOrFail({
                        log,
                        message: 'Failed to create session',
                        context: c.req.valid('header'),
                        run: () => {
                            const title = c.req.valid('json')?.title;
                            const id = repositories.session.create({ userId: currentUserId(), type: 'ask' });
                            if (id && title) {
                                repositories.session.updateTitle({ id, title });
                            }
                            return c.json({ id, message: 'Session created successfully' }, 201);
                        },
                        fail: () => c.json({ error: 'Failed to create session' }, 500),
                    })
            )
            .put(
                '/:session_id',
                userHeader,
                zValidator('param', SessionParamSchema),
                zValidator('json', RenameBodySchema, (result, c) => {
                    if (!result.success) return c.json({ error: 'title is required' }, 400);
                }),
                c => {
                    const { session_id: sessionId } = c.req.valid('param');
                    return answerOrFail({
                        log,
                        message: 'Failed to update session title',
                        context: { sessionId, ...c.req.valid('header') },
                        run: () => {
                            if (!data.ownSession({ sessionId, action: 'rename' })) {
                                return c.json({ success: false, error: 'Unauthorized' }, 200);
                            }
                            return c.json(repositories.session.updateTitle({ id: sessionId, title: c.req.valid('json').title }), 200);
                        },
                        fail: () => c.json({ error: 'Failed to update session title' }, 500),
                    });
                }
            )
            .delete('/:session_id', userHeader, zValidator('param', SessionParamSchema), c => {
                const { session_id: sessionId } = c.req.valid('param');
                return answerOrFail({
                    log,
                    message: 'Failed to delete session',
                    context: { sessionId, ...c.req.valid('header') },
                    run: () => {
                        if (data.ownSession({ sessionId, action: 'delete' })) {
                            repositories.session.deleteWithRelatedData(sessionId);
                        }
                        return c.json({ message: 'Session deleted successfully' }, 200);
                    },
                    fail: () => c.json({ error: 'Failed to delete session' }, 500),
                });
            })
            .get('/stats', userHeader, c =>
                answerOrFail({
                    log,
                    message: 'Failed to get stats',
                    context: c.req.valid('header'),
                    run: () => {
                        const sessions = data.sessions();
                        const now = nowSeconds();
                        const totalMeetingSeconds = sessions
                            .filter(s => s.session_type === 'listen')
                            .reduce((sum, s) => (s.started_at ? sum + Math.max(0, (s.ended_at || now) - s.started_at) : sum), 0);
                        const totalQuestions = sessions.reduce(
                            (sum, s) => sum + (detailsOrNull(s.id)?.ai_messages.filter(m => m.role === 'user').length ?? 0),
                            0
                        );
                        return c.json({ totalMeetingSeconds, totalQuestions }, 200);
                    },
                    fail: () => c.json({ error: 'Failed to retrieve stats' }, 500),
                })
            )
            .get('/search', userHeader, zValidator('query', SearchQuerySchema), c =>
                answerOrFail({
                    log,
                    message: 'Failed to search sessions',
                    context: c.req.valid('header'),
                    run: () => {
                        const { q } = c.req.valid('query');
                        if (!q) {
                            return c.json([], 200);
                        }
                        const needle = q.toLowerCase();
                        return c.json(
                            data.sessions().filter(s => includesText({ text: s.title, needle })),
                            200
                        );
                    },
                    fail: () => c.json({ error: 'Failed to search conversations' }, 500),
                })
            )
            // Paged search by title (the default), by the meetings' summaries (`scope=summary`), or both (`scope=all`).
            .get('/search/page', userHeader, zValidator('query', SearchPageQuerySchema), c =>
                answerOrFail({
                    log,
                    message: 'Failed to search sessions (paged)',
                    context: c.req.valid('header'),
                    run: () => {
                        const { q, scope, limit, offset } = c.req.valid('query');
                        const sessions = data.sessions(); // newest first
                        const page = (items: SessionRow[]) => paged({ items, limit, offset });

                        switch (scope) {
                            case 'all': {
                                if (!q) return c.json(page(sessions), 200);
                                const bySummary = summaryMatches({ sessions, needle: q });
                                return c.json(page(sessions.filter(s => includesText({ text: s.title, needle: q }) || bySummary.has(s.id))), 200);
                            }
                            case 'summary': {
                                const meetings = sessions.filter(s => s.session_type === 'listen');
                                if (!q) return c.json(page(meetings), 200);
                                const bySummary = summaryMatches({ sessions: meetings, needle: q });
                                return c.json(page(meetings.filter(s => bySummary.has(s.id))), 200);
                            }
                            case 'title':
                                if (!q) return c.json(page([]), 200);
                                return c.json(page(sessions.filter(s => includesText({ text: s.title, needle: q }))), 200);
                        }
                    },
                    fail: () => c.json({ error: 'Failed to search conversations (paged)' }, 500),
                })
            )
            .get('/:session_id', userHeader, zValidator('param', SessionParamSchema), c => {
                const { session_id: sessionId } = c.req.valid('param');
                return answerOrFail({
                    log,
                    message: 'Failed to get session details',
                    context: { sessionId, ...c.req.valid('header') },
                    run: () => {
                        const details = data.sessionDetails(sessionId);
                        if (!details) {
                            return c.json({ error: 'Session not found' }, 404);
                        }
                        return c.json(details, 200);
                    },
                    fail: () => c.json({ error: 'Failed to retrieve session details' }, 500),
                });
            })
    );
}
