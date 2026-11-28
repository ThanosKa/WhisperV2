import {
    ensureMockData,
    getSessionDetailsMock,
    getSessionsMock,
    isDevMockEnabled,
    setSessionDetailsMock,
    setSessionsMock,
} from '../devMock';
import { client, userHeader } from './client';
import type { ConversationStats, PagedResult, Session, SessionDetails } from './types';

// Dev init helper
let devInitialized = false;
const initDevIfNeeded = () => {
    if (typeof window === 'undefined') return;
    if (!isDevMockEnabled()) return;
    if (!devInitialized) {
        ensureMockData();
        devInitialized = true;
    }
};

export const searchConversationsPage = async (params: {
    query: string;
    scope?: 'title' | 'summary' | 'all';
    offset?: number;
    limit?: number;
}): Promise<PagedResult<Session>> => {
    const { query, scope = 'title', offset = 0, limit = 10 } = params;

    if (isDevMockEnabled()) {
        initDevIfNeeded();
        const all = getSessionsMock();
        // Default ordering already roughly newest-first in mock initializer
        if (scope === 'all') {
            const items = all.slice(offset, offset + limit);
            const nextOffset = offset + items.length < all.length ? offset + items.length : null;
            return { items, nextOffset, total: all.length };
        }
        if (scope === 'summary') {
            const listen = all.filter(s => s.session_type === 'listen');
            const trimmed = (query || '').trim().toLowerCase();
            if (!trimmed) {
                const items = listen.slice(offset, offset + limit);
                const nextOffset = offset + items.length < listen.length ? offset + items.length : null;
                return { items, nextOffset, total: listen.length };
            }
            const filtered = listen.filter(s => {
                const d = getSessionDetailsMock(s.id);
                if (!d || !d.summary) return false;
                const tldr = (d.summary.tldr || '').toLowerCase();
                const text = (d.summary.text || '').toLowerCase();
                return tldr.includes(trimmed) || text.includes(trimmed);
            });
            const items = filtered.slice(offset, offset + limit);
            const nextOffset = offset + items.length < filtered.length ? offset + items.length : null;
            return { items, nextOffset, total: filtered.length };
        }
        const trimmed = (query || '').trim().toLowerCase();
        if (!trimmed) {
            return { items: [], nextOffset: null, total: 0 };
        }
        const filtered = all.filter(s => (s.title || '').toLowerCase().includes(trimmed));
        const items = filtered.slice(offset, offset + limit);
        const nextOffset = offset + items.length < filtered.length ? offset + items.length : null;
        return { items, nextOffset, total: filtered.length };
    }

    const response = await client.api.conversations.search.page.$get({
        query: { q: query || '', scope, offset: String(offset), limit: String(limit) },
        header: userHeader(),
    });
    if (!response.ok) {
        throw new Error('Failed to search conversations (page)');
    }
    return response.json();
};

export const getMeetingsPage = async ({ offset = 0, limit = 10 }: { offset?: number; limit?: number } = {}): Promise<PagedResult<Session>> => {
    if (isDevMockEnabled()) {
        initDevIfNeeded();
        const all = getSessionsMock().filter(s => s.session_type === 'listen');
        const items = all.slice(offset, offset + limit);
        const nextOffset = offset + items.length < all.length ? offset + items.length : null;
        return { items, nextOffset, total: all.length };
    }
    const response = await client.api.conversations.meetings.$get({
        query: { offset: String(offset), limit: String(limit) },
        header: userHeader(),
    });
    if (!response.ok) throw new Error('Failed to fetch meetings page');
    return response.json();
};

export const getQuestionsPage = async ({ offset = 0, limit = 10 }: { offset?: number; limit?: number } = {}): Promise<PagedResult<Session>> => {
    if (isDevMockEnabled()) {
        initDevIfNeeded();
        const all = getSessionsMock().filter(s => s.session_type === 'ask');
        const items = all.slice(offset, offset + limit);
        const nextOffset = offset + items.length < all.length ? offset + items.length : null;
        return { items, nextOffset, total: all.length };
    }
    const response = await client.api.conversations.questions.$get({
        query: { offset: String(offset), limit: String(limit) },
        header: userHeader(),
    });
    if (!response.ok) throw new Error('Failed to fetch questions page');
    return response.json();
};

export const getConversationStats = async (): Promise<ConversationStats> => {
    if (isDevMockEnabled()) {
        initDevIfNeeded();
        const sessions = getSessionsMock();
        const meetings = sessions.filter(s => s.session_type === 'listen');
        const nowSec = Math.floor(Date.now() / 1000);
        const totalMeetingSeconds = meetings.reduce((sum, s) => {
            const end = s.ended_at || nowSec;
            const dur = Math.max(0, end - (s.started_at ?? 0));
            return sum + dur;
        }, 0);
        let totalQuestions = 0;
        sessions.forEach(s => {
            const details = getSessionDetailsMock(s.id);
            if (details && Array.isArray(details.ai_messages)) {
                totalQuestions += details.ai_messages.filter(m => m.role === 'user').length;
            }
        });
        return { totalMeetingSeconds, totalQuestions };
    }
    const response = await client.api.conversations.stats.$get({ header: userHeader() });
    if (!response.ok) throw new Error('Failed to fetch conversation stats');
    return response.json();
};

export const getSessionDetails = async (sessionId: string): Promise<SessionDetails> => {
    if (isDevMockEnabled()) {
        initDevIfNeeded();
        const details = getSessionDetailsMock(sessionId);
        if (!details) throw new Error('Session not found');
        return details;
    }
    const response = await client.api.conversations[':session_id'].$get({ param: { session_id: sessionId }, header: userHeader() });
    if (!response.ok) throw new Error('Failed to fetch session details');
    return response.json();
};

export const updateSessionTitle = async ({ sessionId, title }: { sessionId: string; title: string }): Promise<void> => {
    if (isDevMockEnabled()) {
        initDevIfNeeded();
        const list = getSessionsMock();
        const idx = list.findIndex(s => s.id === sessionId);
        const current = list[idx];
        if (current) {
            list[idx] = { ...current, title, updated_at: Math.floor(Date.now() / 1000) };
            setSessionsMock(list);
        }
        const details = getSessionDetailsMock(sessionId);
        if (details) {
            details.session.title = title;
            setSessionDetailsMock({ id: sessionId, details });
        }
        // announce update for listeners
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('sessionUpdated'));
        return;
    }
    const response = await client.api.conversations[':session_id'].$put({
        param: { session_id: sessionId },
        json: { title },
        header: userHeader(),
    });
    if (!response.ok) {
        const text = await response.text();
        throw new Error(`Failed to update title: ${response.status} ${text}`);
    }
};

export const deleteSession = async (sessionId: string): Promise<void> => {
    if (isDevMockEnabled()) {
        initDevIfNeeded();
        const list = getSessionsMock().filter(s => s.id !== sessionId);
        setSessionsMock(list);
        try {
            if (typeof window !== 'undefined') localStorage.removeItem('dev_mock_session_details_' + sessionId);
        } catch {}
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('sessionUpdated'));
        return;
    }
    const response = await client.api.conversations[':session_id'].$delete({ param: { session_id: sessionId }, header: userHeader() });
    if (!response.ok) throw new Error('Failed to delete session');
};
