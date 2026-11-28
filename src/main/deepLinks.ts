import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type { Auth, DeepLinkUser } from './auth/auth';
import type { Windows } from './window/windowManager';
import { errorMessage } from './logger/errors';
import { logger } from './logger/logger';

const protocolLog = logger.child({ module: 'Protocol' });
const customUrlLog = logger.child({ module: 'CustomUrl' });
const authLog = logger.child({ module: 'Auth' });

const SCHEME = 'whisper';
const PREFIX = `${SCHEME}://`;

/** The part of Electron's `app` this module uses, so a test can stand in for it. */
export type ProtocolApp = {
    readonly isPackaged: boolean;
    isDefaultProtocolClient(protocol: string): boolean;
    setAsDefaultProtocolClient(protocol: string, executable?: string, args?: string[]): boolean;
    on(event: 'second-instance', listener: (event: unknown, commandLine: string[]) => void): unknown;
    on(event: 'open-url', listener: (event: { preventDefault(): void }, url: string) => void): unknown;
};

export type DeepLinksDependencies = {
    app: ProtocolApp;
    windows: Pick<Windows, 'focusApp' | 'focus' | 'loadUrl' | 'send'>;
    platform: NodeJS.Platform;
    /** `process.argv`: on Windows a link that launched the app is in here. */
    argv: readonly string[];
    execPath: string;
    /** `process.defaultApp`: the app was started by `electron .`, not from an install. */
    defaultApp: boolean;
};

/** What a link needs from auth: the second half of the browser sign-in. */
export type SignInAuth = Pick<Auth, 'completeSignIn'>;

export type DeepLinks = {
    /**
     * Opens the gate: links that came before startup finished are handled now, and later ones at once.
     * `dashboardUrl` is `null` when the dashboard did not start; links that navigate then do nothing.
     */
    start(request: { auth: SignInAuth; dashboardUrl: string | null }): void;
};

// Removes the characters Windows and some terminals put into a link (back slashes, the Korean won sign).
const cleanUrl = (raw: string) => raw.replace(/[\\₩]/g, '');

// On Windows a path such as `C:\app\whisper://x` can be mistaken for a link; a link has just one colon-slash-slash.
const isPlainLink = ({ url, platform }: { url: string; platform: NodeJS.Platform }) =>
    platform !== 'win32' || !url.includes(':') || url.indexOf('://') === url.lastIndexOf(':');

function linkIn({ args, platform }: { args: readonly string[]; platform: NodeJS.Platform }): string | null {
    for (const arg of args) {
        if (!arg.startsWith(PREFIX)) continue;
        const url = cleanUrl(arg);
        if (isPlainLink({ url, platform })) return url;
    }
    return null;
}

// Windows development only: points the `whisper://` registry entry at this checkout.
function registerWindowsDevelopmentProtocol() {
    const repoRoot = path.resolve(__dirname, '../..'); // this file runs from out/main/
    const correctCommand = `"${process.execPath}" "${repoRoot}" "%1"`;
    const key = `HKCU\\Software\\Classes\\${SCHEME}\\shell\\open\\command`;

    const { stdout } = spawnSync('reg', ['query', key, '/ve'], { encoding: 'utf8' });
    if (stdout && stdout.includes(correctCommand)) return;

    protocolLog.info('Dev: re-registering whisper:// protocol');
    const { status, stderr } = spawnSync('reg', ['add', key, '/ve', '/d', correctCommand, '/f'], { encoding: 'utf8' });
    if (status !== 0) protocolLog.warn({ stderr }, 'Dev: protocol auto-registration failed');
}

function registerProtocol({ app, execPath, defaultApp, argv }: Pick<DeepLinksDependencies, 'app' | 'execPath' | 'defaultApp' | 'argv'>) {
    try {
        if (app.isDefaultProtocolClient(SCHEME)) {
            protocolLog.info('Already registered as default protocol client for whisper://');
            return;
        }
        let success: boolean;
        if (defaultApp || !app.isPackaged) {
            // In dev, pass the app folder as an argument so Windows launches the correct project.
            const appArgument = argv[1];
            success = app.setAsDefaultProtocolClient(SCHEME, execPath, appArgument === undefined ? [] : [path.resolve(appArgument)]);
        } else {
            success = app.setAsDefaultProtocolClient(SCHEME);
        }
        if (success) {
            protocolLog.info('Set as default protocol client for whisper://');
        } else {
            protocolLog.warn('Failed to set as default protocol client - this may affect deep linking');
        }
    } catch (error) {
        protocolLog.error({ err: error }, 'Error during protocol registration');
    }
}

/**
 * Registers `whisper://`, listens for links (a second launch on Windows and Linux, `open-url` on macOS)
 * and handles them: the sign-in callback, the personalize link and navigation to a dashboard page.
 * Call it once, as early as the single-instance lock allows. A link that comes before `start` is kept.
 */
export function setupDeepLinks({ app, windows, platform, argv, execPath, defaultApp }: DeepLinksDependencies): DeepLinks {
    if (platform === 'win32' && !app.isPackaged) registerWindowsDevelopmentProtocol();
    registerProtocol({ app, execPath, defaultApp, argv });

    let ready: { auth: SignInAuth; dashboardUrl: string | null } | null = null;
    const waiting: string[] = [];

    async function handle(url: string) {
        if (!ready) {
            customUrlLog.info({ url }, 'Not started, keeping the URL for after startup');
            waiting.push(url);
            return;
        }
        const { auth, dashboardUrl } = ready;
        try {
            customUrlLog.info({ url }, 'Processing URL');
            const parsed = new URL(url);
            const action = parsed.hostname;
            const params = Object.fromEntries(parsed.searchParams);
            customUrlLog.info({ action, params }, 'Custom URL action');

            switch (action) {
                case 'login':
                case 'auth-success':
                    await signInFromLink({ auth, params });
                    break;
                case 'personalize':
                    openDashboardPage({ page: 'settings', dashboardUrl });
                    break;
                default:
                    openDashboardPage({ page: action, dashboardUrl });
            }
        } catch (error) {
            customUrlLog.error({ err: error }, 'Error parsing URL');
        }
    }

    async function signInFromLink({ auth, params }: { auth: SignInAuth; params: Record<string, string> }) {
        const { sessionUuid, uid, email, displayName } = params;
        authLog.info({ params }, 'Deep link callback received');

        if (!sessionUuid) {
            authLog.error('Webapp auth callback is missing session UUID');
            return;
        }

        try {
            const deepLinkUser: DeepLinkUser | null =
                uid && email ? { uid, email, displayName: displayName ? decodeURIComponent(displayName) : 'User' } : null;

            // The user-change notice tells the windows (broadcast at startup).
            await auth.completeSignIn({ sessionUuid, deepLinkUser });
            authLog.info({ sessionUuid }, 'Signed in with session UUID');

            if (!windows.focus({ window: 'header' })) authLog.error('Header window not found after auth callback');
        } catch (error) {
            authLog.error({ err: error }, 'Error during session validation or sign-in');
            // The UI will not change, and the user can try again.
            windows.send({ window: 'header', channel: 'auth-failed', args: [{ message: errorMessage(error) }] });
        }
    }

    function openDashboardPage({ page, dashboardUrl }: { page: string; dashboardUrl: string | null }) {
        if (!windows.focus({ window: 'header' })) {
            customUrlLog.error({ page }, 'Header window not found for deep link');
            return;
        }
        if (!dashboardUrl) {
            customUrlLog.warn({ page }, 'Dashboard not started, not navigating');
            return;
        }
        const target = `${dashboardUrl}/${page}`;
        customUrlLog.info({ target }, 'Navigating webview');
        windows.loadUrl({ window: 'header', url: target });
    }

    app.on('second-instance', (_event, commandLine) => {
        protocolLog.info({ commandLine }, 'Second instance command line');
        windows.focusApp();

        const url = linkIn({ args: commandLine, platform });
        if (url) {
            void handle(url);
        } else {
            protocolLog.info('No valid protocol URL found in command line arguments');
        }
    });

    app.on('open-url', (event, url) => {
        event.preventDefault();
        protocolLog.info({ url }, 'Received URL via open-url');
        if (!url.startsWith(PREFIX)) {
            protocolLog.warn({ url }, 'Invalid URL format');
            return;
        }
        void handle(cleanUrl(url));
    });

    if (platform === 'win32') {
        protocolLog.info({ argv }, 'Initial process.argv');
        const initial = linkIn({ args: argv, platform });
        if (initial) {
            protocolLog.info({ url: initial }, 'Found protocol URL in initial arguments');
            waiting.push(initial);
        }
    }

    return {
        start(request) {
            ready = request;
            for (const url of waiting.splice(0)) {
                protocolLog.info({ url }, 'Processing pending URL');
                void handle(url);
            }
        },
    };
}
