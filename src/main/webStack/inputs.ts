import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { DEFAULT_USER_ID } from '../db/defaultUser';

// The inputs that several routes share, parsed with zod through Hono's validator.

/**
 * The dashboard's `X-User-ID` header, `default_user` when it is missing (backend_node's
 * `identifyUser`). Routes log it; whose data comes back is still the signed-in user's.
 */
export const userHeader = zValidator(
    'header',
    z.object({ 'x-user-id': z.string().optional() }).transform(headers => ({ headerUserId: headers['x-user-id'] || DEFAULT_USER_ID }))
);

/** backend_node's paging: `limit` 1-50 (default 10), `offset` from 0 (default 0). */
export const PageQuerySchema = z.object({
    limit: z.string().optional(),
    offset: z.string().optional(),
});

export const pageBounds = ({ limit, offset }: z.infer<typeof PageQuerySchema>) => ({
    limit: Math.max(1, Math.min(parseInt(limit || '10', 10), 50)),
    offset: Math.max(0, parseInt(offset || '0', 10)),
});

/** One page of `items`, with `nextOffset` null on the last page. */
export function paged<T>({ items, limit, offset }: { items: T[]; limit: number; offset: number }) {
    const page = items.slice(offset, offset + limit);
    return {
        items: page,
        nextOffset: offset + page.length < items.length ? offset + page.length : null,
        total: items.length,
    };
}
