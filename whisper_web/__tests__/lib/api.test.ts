import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { deleteSession, getConversationStats, getMeetingsPage } from '@/lib/api/conversations';
import { getUserProfile } from '@/lib/api/user';
import { desktop, makeUser, server } from '../support/desktop';
import { fixtureState } from '../support/fixture';

describe('api against the desktop', () => {
    it("sends the stored user's id, which the desktop's backend reads as the user", async () => {
        localStorage.setItem('whisper_user', JSON.stringify(makeUser({ uid: 'user-42' })));
        let sentUserId: string | null = null;
        server.use(
            http.get('/api/user/profile', ({ request }) => {
                sentUserId = request.headers.get('X-User-ID');
                return HttpResponse.json(makeUser({ uid: 'user-42' }));
            })
        );

        await getUserProfile();

        expect(sentUserId).toBe('user-42');
    });

    it.each([
        { stored: 'not json', kept: null },
        { stored: JSON.stringify({ email: 'no-uid@example.com' }), kept: JSON.stringify({ email: 'no-uid@example.com' }) },
    ])('sends no user id when the stored user is $stored, and drops it only when it is not JSON', async ({ stored, kept }) => {
        localStorage.setItem('whisper_user', stored);
        let sentUserId: string | null = 'not read';
        server.use(
            http.get('/api/user/profile', ({ request }) => {
                sentUserId = request.headers.get('X-User-ID');
                return HttpResponse.json(makeUser({ uid: 'desktop-user' }));
            })
        );

        await getUserProfile();

        expect(sentUserId).toBeNull();
        expect(localStorage.getItem('whisper_user')).toBe(kept);
    });
});

describe('api on the fixture desktop', () => {
    it('pages the fixture meetings ten at a time', async () => {
        Object.assign(desktop, fixtureState());

        const page = await getMeetingsPage({ offset: 0, limit: 10 });

        expect(page.items).toHaveLength(10);
        expect(page.nextOffset).toBe(10);
        expect(page.total).toBe(13);
    });

    it('adds up the fixture meeting time and the questions asked in it', async () => {
        Object.assign(desktop, fixtureState());

        expect(await getConversationStats()).toEqual({ totalMeetingSeconds: 34_894, totalQuestions: 65 });
    });

    it('removes a deleted session from the fixture sessions', async () => {
        Object.assign(desktop, fixtureState());

        await deleteSession('sess-2');

        expect((await getMeetingsPage({ offset: 0, limit: 50 })).items.map(session => session.id)).not.toContain('sess-2');
    });
});
