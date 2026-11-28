import fs from 'node:fs';
import path from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { createDesktopData, type WebAppDependencies } from './desktopData';
import { authRoutes } from './routes/auth';
import { conversationRoutes } from './routes/conversations';
import { presetRoutes } from './routes/presets';
import { userRoutes } from './routes/user';

export type { WebAppDependencies } from './desktopData';

// The dashboard on one origin: the API under `/api/...` and the static Next export, from one Hono
// app. The routes are chained, so `AppType` carries each route's input and output for the
// dashboard's typed client, which imports it with `import type` only.

const isDirectory = (file: string) => {
    try {
        return fs.statSync(file).isDirectory();
    } catch {
        return false;
    }
};

export function createWebApp(dependencies: WebAppDependencies & { staticDir: string | null }) {
    const { staticDir, log } = dependencies;
    const data = createDesktopData(dependencies);

    const api = new Hono()
        .route('/auth', authRoutes({ data, log }))
        .route('/user', userRoutes({ data, ...dependencies }))
        .route('/conversations', conversationRoutes({ data, ...dependencies }))
        .route('/presets', presetRoutes({ data, ...dependencies }));

    const app = new Hono()
        .use(async (c, next) => {
            await next();
            if (c.res.status >= 400) {
                log.warn({ method: c.req.method, path: c.req.path, status: c.res.status }, 'Dashboard request failed');
            }
        })
        .route('/api', api)
        // Until the dashboard's typed client (ticket 10): today's dashboard reads its API origin from
        // here, and the API is now on its own origin.
        .get('/runtime-config.json', c => {
            const origin = new URL(c.req.url).origin;
            return c.json({ API_URL: origin, WEB_URL: origin, timestamp: Date.now() }, 200);
        });

    app.onError((err, c) => {
        if (err instanceof HTTPException) return err.getResponse();
        log.error({ err, method: c.req.method, path: c.req.path }, 'Dashboard request threw');
        return c.json({ error: 'Internal Server Error' }, 500);
    });

    if (staticDir) {
        app.use(async (c, next) => {
            // A page folder without its trailing slash: redirect as express.static did, so the export's
            // `trailingSlash` URLs stay the ones the browser shows.
            if (!c.req.path.endsWith('/') && !c.req.path.includes('..') && isDirectory(path.join(staticDir, c.req.path))) {
                const url = new URL(c.req.url);
                return c.redirect(`${url.pathname}/${url.search}`, 301);
            }
            return next();
        });
        // `/settings` is the export's `settings.html` when there is one, as main's front server served it.
        app.use(
            serveStatic({
                root: staticDir,
                rewriteRequestPath: requestPath => (requestPath !== '/' && !requestPath.includes('.') ? `${requestPath}.html` : requestPath),
            })
        );
        app.use(serveStatic({ root: staticDir }));
    }

    return app;
}

export type AppType = ReturnType<typeof createWebApp>;
