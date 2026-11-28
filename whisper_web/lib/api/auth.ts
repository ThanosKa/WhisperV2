import { client, userHeader } from './client';

/**
 * Whether the page is served by the desktop app, which is the one origin that answers `/api/auth/status`.
 * A signed-out desktop answers 500 there, and a plain browser page server answers 404 or nothing.
 */
export const isServedByDesktop = async (): Promise<boolean> => {
    try {
        const response = await client.api.auth.status.$get({ header: userHeader() });
        const status: number = response.status;
        return status !== 404;
    } catch {
        return false;
    }
};
