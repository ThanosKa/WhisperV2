import { shell } from 'electron';
import Store from 'electron-store';
import { env } from '../config/env';
import { liveRepositories } from '../db/liveRepositories';
import { startAuth, type Auth, type CurrentUser } from './auth';

let running: Auth | null = null;

/**
 * Starts the app's one `auth`, on the `auth-session` electron-store and the real WhisperAPP. The
 * startup file calls it once the database is open.
 */
export async function startLiveAuth(): Promise<Auth> {
    const repositories = liveRepositories();
    running = await startAuth({
        store: new Store<Record<string, unknown>>({ name: 'auth-session' }),
        apiBaseUrl: env.API_BASE_URL,
        fetch: (input, init) => fetch(input, init),
        openBrowser: url => shell.openExternal(url),
        users: repositories.user,
        sessions: repositories.session,
    });
    return running;
}

/**
 * Who is signed in, for the services not yet built by the composition root. A stop-gap: the factory
 * tickets (05-08) pass `currentUser` in as a dependency, and this file is deleted.
 */
export const currentUser = (): CurrentUser => running?.currentUser() ?? { kind: 'signedOut' };
