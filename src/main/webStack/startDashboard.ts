import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { Auth } from '../auth/auth';
import { userIdOf } from '../db/currentUser';
import type { Repositories } from '../db/createRepositories';
import type { SettingsService } from '../settings/settingsService';
import { logger } from '../logger/logger';
import { createWebApp } from './webApp';
import { startWebStack } from './webStack';

const log = logger.child({ module: 'WebStack' });

// The dashboard's static export: inside the packaged app, or whisper_web's build in development
// (main is bundled into out/main/, so `__dirname` is that folder).
const staticDir = (): string =>
    app.isPackaged ? path.join(process.resourcesPath, 'out') : path.join(__dirname, '..', '..', 'whisper_web', 'out');

/**
 * Serves the dashboard (its pages and `/api/...`) on one port until the app quits, and returns its
 * address. Without the dashboard's build it quits the app and returns `null`.
 */
export async function startDashboard({
    auth,
    repositories,
    settingsService,
}: {
    auth: Pick<Auth, 'currentUser'>;
    repositories: Repositories;
    settingsService: Pick<SettingsService, 'notifyPresetUpdate'>;
}): Promise<string | null> {
    log.info('Starting web stack');

    const dir = staticDir();
    if (!fs.existsSync(dir)) {
        log.error({ staticDir: dir }, "Frontend build directory not found. Run 'pnpm run build:web' first.");
        app.quit();
        return null;
    }

    const webApp = createWebApp({
        repositories,
        currentUserId: () => userIdOf(auth.currentUser()),
        currentCloudUser: () => {
            const user = auth.currentUser();
            return user.kind === 'signedIn' ? user.profile : null;
        },
        notifyPresetUpdate: settingsService.notifyPresetUpdate,
        log,
        staticDir: dir,
    });
    const stack = await startWebStack({ app: webApp });
    app.once('before-quit', () => void stack.close());

    log.info({ url: stack.url, staticDir: dir }, 'Dashboard and API served on one port');
    return stack.url;
}
