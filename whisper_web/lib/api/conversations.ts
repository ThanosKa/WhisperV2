import { client, userHeader } from './client';
import type { ConversationStats, PagedResult, Session, SessionDetails } from './types';

export const searchConversationsPage = async (params: {
    query: string;
    scope?: 'title' | 'summary' | 'all';
    offset?: number;
    limit?: number;
}): Promise<PagedResult<Session>> => {
    const { query, scope = 'title', offset = 0, limit = 10 } = params;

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
    const response = await client.api.conversations.meetings.$get({
        query: { offset: String(offset), limit: String(limit) },
        header: userHeader(),
    });
    if (!response.ok) throw new Error('Failed to fetch meetings page');
    return response.json();
};

export const getQuestionsPage = async ({ offset = 0, limit = 10 }: { offset?: number; limit?: number } = {}): Promise<PagedResult<Session>> => {
    const response = await client.api.conversations.questions.$get({
        query: { offset: String(offset), limit: String(limit) },
        header: userHeader(),
    });
    if (!response.ok) throw new Error('Failed to fetch questions page');
    return response.json();
};

export const getConversationStats = async (): Promise<ConversationStats> => {
    const response = await client.api.conversations.stats.$get({ header: userHeader() });
    if (!response.ok) throw new Error('Failed to fetch conversation stats');
    return response.json();
};

export const getSessionDetails = async (sessionId: string): Promise<SessionDetails> => {
    const response = await client.api.conversations[':session_id'].$get({ param: { session_id: sessionId }, header: userHeader() });
    if (!response.ok) throw new Error('Failed to fetch session details');
    return response.json();
};

export const updateSessionTitle = async ({ sessionId, title }: { sessionId: string; title: string }): Promise<void> => {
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
    const response = await client.api.conversations[':session_id'].$delete({ param: { session_id: sessionId }, header: userHeader() });
    if (!response.ok) throw new Error('Failed to delete session');
};
