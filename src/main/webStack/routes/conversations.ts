import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { SessionIdSchema, type SessionId } from '../../../shared/sessionId';
import type { SessionRow } from '../../db/repositories/session';
import type { DesktopData, WebAppDependencies } from '../desktopData';
import { PageQuerySchema, pageBounds, paged, userHeader } from '../inputs';

const SessionParamSchema = z.object({ session_id: SessionIdSchema });

const PageQuery = PageQuerySchema.transform(pageBounds);

const CreateBodySchema = z.looseObject({ title: z.string().optional() }).nullish();

const RenameBodySchema = z.looseObject({ title: z.string().min(1) });

const SearchQuerySchema = z.object({ q: z.string().optional() }).transform(({ q }) => ({ q: (q || '').trim() }));

const SearchPageQuerySchema = PageQuerySchema.extend({ q: z.string().optional(), scope: z.string().optional() }).transform(query => ({
    ...pageBounds(query),
    q: (query.q || '').trim().toLowerCase(),
    scope: (query.scope || 'title').trim().toLowerCase(),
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
            .get('/', userHeader, c => {
                try {
                    return c.json(data.sessions(), 200);
                } catch (err) {
                    log.error({ err, ...c.req.valid('header') }, 'Failed to get sessions');
                    return c.json({ error: 'Failed to retrieve sessions' }, 500);
                }
            })
            .get('/meetings', userHeader, zValidator('query', PageQuery), c => {
                try {
                    return c.json(paged({ items: ofType('listen'), ...c.req.valid('query') }), 200);
                } catch (err) {
                    log.error({ err, ...c.req.valid('header') }, 'Failed to get meetings');
                    return c.json({ error: 'Failed to retrieve meetings' }, 500);
                }
            })
            .get('/questions', userHeader, zValidator('query', PageQuery), c => {
                try {
                    return c.json(paged({ items: ofType('ask'), ...c.req.valid('query') }), 200);
                } catch (err) {
                    log.error({ err, ...c.req.valid('header') }, 'Failed to get questions');
                    return c.json({ error: 'Failed to retrieve questions' }, 500);
                }
            })
            .post(
                '/',
                userHeader,
                zValidator('json', CreateBodySchema, (result, c) => {
                    if (!result.success) return c.json({ error: 'Failed to create session' }, 500);
                }),
                c => {
                    try {
                        const title = c.req.valid('json')?.title;
                        const id = repositories.session.create({ userId: currentUserId(), type: 'ask' });
                        if (id && title) {
                            repositories.session.updateTitle({ id, title });
                        }
                        return c.json({ id, message: 'Session created successfully' }, 201);
                    } catch (err) {
                        log.error({ err, ...c.req.valid('header') }, 'Failed to create session');
                        return c.json({ error: 'Failed to create session' }, 500);
                    }
                }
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
                    try {
                        if (!data.ownSession({ sessionId, action: 'rename' })) {
                            return c.json({ success: false, error: 'Unauthorized' }, 200);
                        }
                        return c.json(repositories.session.updateTitle({ id: sessionId, title: c.req.valid('json').title }), 200);
                    } catch (err) {
                        log.error({ err, sessionId, ...c.req.valid('header') }, 'Failed to update session title');
                        return c.json({ error: 'Failed to update session title' }, 500);
                    }
                }
            )
            .delete('/:session_id', userHeader, zValidator('param', SessionParamSchema), c => {
                const { session_id: sessionId } = c.req.valid('param');
                try {
                    if (data.ownSession({ sessionId, action: 'delete' })) {
                        repositories.session.deleteWithRelatedData(sessionId);
                    }
                    return c.json({ message: 'Session deleted successfully' }, 200);
                } catch (err) {
                    log.error({ err, sessionId, ...c.req.valid('header') }, 'Failed to delete session');
                    return c.json({ error: 'Failed to delete session' }, 500);
                }
            })
            .get('/stats', userHeader, c => {
                try {
                    const sessions = data.sessions();
                    const nowSec = Math.floor(Date.now() / 1000);
                    const totalMeetingSeconds = sessions
                        .filter(s => s.session_type === 'listen')
                        .reduce((sum, s) => (s.started_at ? sum + Math.max(0, (s.ended_at || nowSec) - s.started_at) : sum), 0);
                    const totalQuestions = sessions.reduce(
                        (sum, s) => sum + (detailsOrNull(s.id)?.ai_messages.filter(m => m.role === 'user').length ?? 0),
                        0
                    );
                    return c.json({ totalMeetingSeconds, totalQuestions }, 200);
                } catch (err) {
                    log.error({ err, ...c.req.valid('header') }, 'Failed to get stats');
                    return c.json({ error: 'Failed to retrieve stats' }, 500);
                }
            })
            .get('/search', userHeader, zValidator('query', SearchQuerySchema), c => {
                try {
                    const { q } = c.req.valid('query');
                    if (!q) {
                        return c.json([], 200);
                    }
                    const needle = q.toLowerCase();
                    return c.json(
                        data.sessions().filter(s => includesText({ text: s.title, needle })),
                        200
                    );
                } catch (err) {
                    log.error({ err, ...c.req.valid('header') }, 'Failed to search sessions');
                    return c.json({ error: 'Failed to search conversations' }, 500);
                }
            })
            // Paged search by title (the default), by the meetings' summaries (`scope=summary`), or both (`scope=all`).
            .get('/search/page', userHeader, zValidator('query', SearchPageQuerySchema), c => {
                try {
                    const { q, scope, limit, offset } = c.req.valid('query');
                    const sessions = data.sessions(); // newest first
                    const page = (items: SessionRow[]) => paged({ items, limit, offset });

                    if (scope === 'all') {
                        if (!q) return c.json(page(sessions), 200);
                        const bySummary = summaryMatches({ sessions, needle: q });
                        return c.json(page(sessions.filter(s => includesText({ text: s.title, needle: q }) || bySummary.has(s.id))), 200);
                    }
                    if (scope === 'summary') {
                        const meetings = sessions.filter(s => s.session_type === 'listen');
                        if (!q) return c.json(page(meetings), 200);
                        const bySummary = summaryMatches({ sessions: meetings, needle: q });
                        return c.json(page(meetings.filter(s => bySummary.has(s.id))), 200);
                    }
                    if (!q) return c.json(page([]), 200);
                    return c.json(page(sessions.filter(s => includesText({ text: s.title, needle: q }))), 200);
                } catch (err) {
                    log.error({ err, ...c.req.valid('header') }, 'Failed to search sessions (paged)');
                    return c.json({ error: 'Failed to search conversations (paged)' }, 500);
                }
            })
            .get('/:session_id', userHeader, zValidator('param', SessionParamSchema), c => {
                const { session_id: sessionId } = c.req.valid('param');
                try {
                    const details = data.sessionDetails(sessionId);
                    if (!details) {
                        return c.json({ error: 'Session not found' }, 404);
                    }
                    return c.json(details, 200);
                } catch (err) {
                    log.error({ err, sessionId, ...c.req.valid('header') }, 'Failed to get session details');
                    return c.json({ error: 'Failed to retrieve session details' }, 500);
                }
            })
    );
}
