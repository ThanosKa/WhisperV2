import { Hono } from 'hono';
import type { DesktopData, WebAppDependencies } from '../desktopData';
import { userHeader } from '../inputs';

export function authRoutes({ data, log }: { data: DesktopData; log: WebAppDependencies['log'] }) {
    return new Hono().get('/status', userHeader, c => {
        try {
            const user = data.userProfile();
            if (!user) {
                return c.json({ error: 'Default user not initialized' }, 500);
            }
            return c.json({ authenticated: true, user: { id: user.uid, name: user.display_name } }, 200);
        } catch (err) {
            log.error({ err, ...c.req.valid('header') }, 'Failed to get auth status');
            return c.json({ error: 'Failed to retrieve auth status' }, 500);
        }
    });
}
