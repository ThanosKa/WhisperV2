import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { errorMessage } from '../../logger/errors';
import { answerOrFail } from '../answerOrFail';
import type { DesktopData, WebAppDependencies } from '../desktopData';
import { userHeader } from '../inputs';

const UpdateProfileBodySchema = z.object({ displayName: z.string() });

const FindOrCreateBodySchema = z.object({ uid: z.string().min(1), displayName: z.string().nullish(), email: z.string().nullish() });

/** A body with a truthy `uid`: backend_node answered 400 without one, and 500 when the rest did not parse. */
const HasUidSchema = z.looseObject({ uid: z.custom(uid => !!uid) });

const BatchQuerySchema = z.object({ include: z.string().optional() });

const ALL_PARTS = ['profile', 'presets', 'sessions'];

export function userRoutes({
    data,
    repositories,
    currentUserId,
    log,
}: { data: DesktopData } & Pick<WebAppDependencies, 'repositories' | 'currentUserId' | 'log'>) {
    return new Hono()
        .put(
            '/profile',
            userHeader,
            zValidator('json', UpdateProfileBodySchema, (result, c) => {
                if (!result.success) return c.json({ error: 'Failed to update profile' }, 500);
            }),
            c =>
                answerOrFail({
                    log,
                    message: 'Failed to update profile',
                    context: c.req.valid('header'),
                    run: () => {
                        repositories.user.update({ userId: currentUserId(), ...c.req.valid('json') });
                        return c.json({ message: 'Profile updated successfully' }, 200);
                    },
                    fail: () => c.json({ error: 'Failed to update profile' }, 500),
                })
        )
        .get('/profile', userHeader, c =>
            answerOrFail({
                log,
                message: 'Failed to get profile',
                context: c.req.valid('header'),
                run: () => {
                    const user = data.userProfile();
                    if (!user) {
                        return c.json(
                            { error: 'User not found', details: 'User profile not found in local database. Authentication may be required.' },
                            404
                        );
                    }
                    return c.json(user, 200);
                },
                fail: err => c.json({ error: 'Failed to get profile', details: errorMessage(err), ipcError: true }, 500),
            })
        )
        .post(
            '/find-or-create',
            userHeader,
            zValidator('json', FindOrCreateBodySchema, (result, c) => {
                if (result.success) return;
                if (!HasUidSchema.safeParse(result.data).success) {
                    return c.json({ error: 'User data with uid is required' }, 400);
                }
                return c.json({ error: 'Failed to find or create user', details: result.error.message }, 500);
            }),
            c =>
                answerOrFail({
                    log,
                    message: 'Failed to find or create user',
                    context: c.req.valid('header'),
                    run: () => c.json(repositories.user.findOrCreate(c.req.valid('json')) ?? null, 200),
                    fail: err => c.json({ error: 'Failed to find or create user', details: errorMessage(err) }, 500),
                })
        )
        .delete('/profile', userHeader, c =>
            answerOrFail({
                log,
                message: 'Failed to delete user account',
                context: c.req.valid('header'),
                run: () => {
                    repositories.user.deleteById({ userId: currentUserId() });
                    return c.json({ message: 'User account and all data deleted successfully.' }, 200);
                },
                fail: () => c.json({ error: 'Failed to delete user account' }, 500),
            })
        )
        .get(
            '/batch',
            userHeader,
            zValidator('query', BatchQuerySchema, (result, c) => {
                if (!result.success) return c.json({ error: 'Failed to get batch data' }, 500);
            }),
            c =>
                answerOrFail({
                    log,
                    message: 'Failed to get batch data',
                    context: c.req.valid('header'),
                    run: () => {
                        const { include } = c.req.valid('query');
                        const parts = include ? include.split(',').map(part => part.trim()) : ALL_PARTS;
                        // Only the parts asked for, in this order: profile, presets, sessions
                        return c.json(
                            {
                                ...(parts.includes('profile') ? { profile: data.userProfile() } : {}),
                                ...(parts.includes('presets') ? { presets: data.presets() } : {}),
                                ...(parts.includes('sessions') ? { sessions: data.sessions() } : {}),
                            },
                            200
                        );
                    },
                    fail: () => c.json({ error: 'Failed to get batch data' }, 500),
                })
        );
}
