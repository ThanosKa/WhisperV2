// First import, so `.env` is loaded before any other module reads `process.env`.
import 'dotenv/config';
// Then the environment, parsed once: a wrong value stops startup here with the variable's name.
import { env } from './config/env';

import { app, dialog, desktopCapturer, globalShortcut, session, type Streams } from 'electron';
import Store from 'electron-store';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { autoUpdater, type UpdateInfo } from 'electron-updater';
import { createWindows, windows } from './window/windowManager';
import listenService from './listen/listenService';
import databaseInitializer from './db/databaseInitializer';
import sqliteClient from './db/sqliteClient';
import { createRepositories, type Repositories } from './db/createRepositories';
import askService from './ask/askService';
import { userIdOf, type Auth, type CurrentUser, type DeepLinkUser } from './auth/auth';
import { startLiveAuth } from './auth/liveAuth';
import { toUserState } from './auth/userState';
import { createSettingsService, type SettingsService } from './settings/settingsService';
import { registerSettingsIpc } from './settings/settingsIpc';
import { provideLiveSettings } from './settings/liveSettings';
import { createShortcutsService } from './shortcuts/shortcutsService';
import { registerShortcutsIpc } from './shortcuts/shortcutsIpc';
import { errorMessage } from './logger/errors';
import { logger } from './logger/logger';
import featureBridge from './bridge/featureBridge';
import windowBridge from './bridge/windowBridge';
import { createWebApp } from './webStack/webApp';
import { startWebStack } from './webStack/webStack';

const log = logger.child({ module: 'Main' });
const protocolLog = logger.child({ module: 'Protocol' });
const shutdownLog = logger.child({ module: 'Shutdown' });
const webLog = logger.child({ module: 'WebStack' });
const customUrlLog = logger.child({ module: 'CustomUrl' });
const authLog = logger.child({ module: 'Auth' });
const updaterLog = logger.child({ module: 'AutoUpdater' });

// The app name and the single-instance lock are set by ./entry before this module loads.

// -------------------------------------------------
//  auto-register protocol for dev (Windows only)
// -------------------------------------------------
if (process.platform === 'win32' && !app.isPackaged) {
    const repoRoot = path.resolve(__dirname, '../..'); // repo folder (this file runs from out/main/)
    const correctCmd = `"${process.execPath}" "${repoRoot}" "%1"`;

    const key = 'HKCU\\Software\\Classes\\whisper\\shell\\open\\command';

    // 1) check current value
    const { stdout } = spawnSync('reg', ['query', key, '/ve'], { encoding: 'utf8' });
    const needsUpdate = !stdout || !stdout.includes(correctCmd);

    if (needsUpdate) {
        log.info('Dev: re-registering whisper:// protocol');
        // 2) set new value
        const { status, stderr } = spawnSync('reg', ['add', key, '/ve', '/d', correctCmd, '/f'], { encoding: 'utf8' });
        if (status !== 0) {
            log.warn({ stderr }, 'Dev: protocol auto-registration failed');
        }
    }
}

// Setup protocol after single instance lock (./entry) so second-instance events are caught correctly
setupProtocolHandling();

// Global variables
// The dashboard's address, from the web stack once it listens; `null` before, or when its build is missing and startup quits.
let dashboardUrl: string | null = null;
// Who is signed in; `null` until startup has opened the database and restored the stored session.
let auth: Auth | null = null;
let isShuttingDown = false; // Flag to prevent infinite shutdown loop

// Native deep link handling - cross-platform compatible
let pendingDeepLinkUrl: string | null = null;

function setupProtocolHandling() {
    // Protocol registration - must be done before app is ready
    try {
        const isDevRegistration = process.defaultApp || !app.isPackaged;
        if (!app.isDefaultProtocolClient('whisper')) {
            // In dev, pass the app folder as an argument so Windows launches the correct project
            let success = false;
            if (isDevRegistration) {
                const appArgument = process.argv[1];
                const appArg = appArgument === undefined ? [] : [path.resolve(appArgument)];
                success = app.setAsDefaultProtocolClient('whisper', process.execPath, appArg);
            } else {
                success = app.setAsDefaultProtocolClient('whisper');
            }
            if (success) {
                protocolLog.info('Set as default protocol client for whisper://');
            } else {
                protocolLog.warn('Failed to set as default protocol client - this may affect deep linking');
            }
        } else {
            protocolLog.info('Already registered as default protocol client for whisper://');
        }
    } catch (error) {
        protocolLog.error({ err: error }, 'Error during protocol registration');
    }

    // Handle protocol URLs on Windows/Linux
    app.on('second-instance', (_event, commandLine) => {
        protocolLog.info({ commandLine }, 'Second instance command line');

        focusMainWindow();

        let protocolUrl = null;

        // Search through all command line arguments for a valid protocol URL
        for (const arg of commandLine) {
            if (arg && typeof arg === 'string' && arg.startsWith('whisper://')) {
                // Clean up the URL by removing problematic characters
                const cleanUrl = arg.replace(/[\\₩]/g, '');

                // Additional validation for Windows
                if (process.platform === 'win32') {
                    // On Windows, ensure the URL doesn't contain file path indicators
                    if (!cleanUrl.includes(':') || cleanUrl.indexOf('://') === cleanUrl.lastIndexOf(':')) {
                        protocolUrl = cleanUrl;
                        break;
                    }
                } else {
                    protocolUrl = cleanUrl;
                    break;
                }
            }
        }

        if (protocolUrl) {
            protocolLog.info({ url: protocolUrl }, 'Valid URL found from second instance');
            void handleCustomUrl(protocolUrl);
        } else {
            protocolLog.info({ commandLine }, 'No valid protocol URL found in command line arguments');
        }
    });

    // Handle protocol URLs on macOS
    app.on('open-url', (event, url) => {
        event.preventDefault();
        protocolLog.info({ url }, 'Received URL via open-url');

        if (!url || !url.startsWith('whisper://')) {
            protocolLog.warn({ url }, 'Invalid URL format');
            return;
        }

        if (app.isReady()) {
            void handleCustomUrl(url);
        } else {
            pendingDeepLinkUrl = url;
            protocolLog.info('App not ready, storing URL for later');
        }
    });
}

function focusMainWindow() {
    return windows.focusApp();
}

if (process.platform === 'win32') {
    for (const arg of process.argv) {
        if (arg && typeof arg === 'string' && arg.startsWith('whisper://')) {
            // Clean up the URL by removing problematic characters (korean characters issue...)
            const cleanUrl = arg.replace(/[\\₩]/g, '');

            if (!cleanUrl.includes(':') || cleanUrl.indexOf('://') === cleanUrl.lastIndexOf(':')) {
                protocolLog.info({ url: cleanUrl }, 'Found protocol URL in initial arguments');
                pendingDeepLinkUrl = cleanUrl;
                break;
            }
        }
    }

    protocolLog.info({ argv: process.argv }, 'Initial process.argv');
}

void app.whenReady().then(async () => {
    // Configure auto-updater
    void autoUpdater.checkForUpdatesAndNotify();

    // Log update events for debugging
    autoUpdater.on('checking-for-update', () => {
        updaterLog.info('Checking for update');
    });

    autoUpdater.on('update-available', (info: UpdateInfo) => {
        updaterLog.info({ info }, 'Update available');
        // Broadcast to all windows
        const releaseUrl = `https://github.com/ThanosKa/whisper-desktop/releases/latest`;
        windows.broadcast({
            channel: 'app:update-available',
            args: [{ version: info.version, releaseDate: info.releaseDate, releaseName: info.releaseName, releaseUrl }],
        });
    });

    autoUpdater.on('update-not-available', (info: UpdateInfo) => {
        updaterLog.info({ info }, 'Update not available');
        // Broadcast to all windows
        windows.broadcast({ channel: 'app:update-not-available', args: [{ currentVersion: app.getVersion() }] });
    });

    autoUpdater.on('error', err => {
        updaterLog.error({ err }, 'Auto-updater error');
        // Broadcast to all windows
        windows.broadcast({ channel: 'app:update-error', args: [{ error: err.message || 'Unknown update error' }] });
    });

    autoUpdater.on('download-progress', progressObj => {
        updaterLog.info({ percent: progressObj.percent }, 'Download progress');
    });

    autoUpdater.on('update-downloaded', info => {
        updaterLog.info({ info }, 'Update downloaded');
        // Broadcast to all windows
        windows.broadcast({
            channel: 'app:update-downloaded',
            args: [{ version: info.version, releaseDate: info.releaseDate, releaseName: info.releaseName }],
        });
    });

    // Setup native loopback audio capture for Windows
    session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
        try {
            // Try to detect which display the app is on (prefer Ask window)
            const targetDisplayId = windows.appDisplayId();

            desktopCapturer
                .getSources({ types: ['screen'] })
                .then(sources => {
                    let videoSource = sources[0];
                    if (targetDisplayId != null) {
                        const idStr = String(targetDisplayId);
                        const byDisplayId = sources.find(s => String(s.display_id || '') === idStr);
                        if (byDisplayId) {
                            videoSource = byDisplayId;
                        } else {
                            const parsed = sources.find(s => {
                                const parts = String(s.id || '').split(':');
                                return parts.length >= 2 && parts[1] === idStr;
                            });
                            if (parsed) videoSource = parsed;
                        }
                    }
                    const streams: Streams = videoSource ? { video: videoSource, audio: 'loopback' } : { audio: 'loopback' };
                    callback(streams);
                })
                .catch(error => {
                    log.error({ err: error }, 'Failed to get desktop capturer sources');
                    callback({});
                });
        } catch (e) {
            log.error({ err: e }, 'DisplayMediaRequestHandler error');
            callback({});
        }
    });

    // Initialize core services
    try {
        await databaseInitializer.initialize();
        log.info('Database initialized');

        auth = await startLiveAuth();
        auth.subscribe(broadcastUserState);

        // The composition root: each service is built here, in dependency order, from what it
        // needs, and each feature registers its own IPC channels.
        const repositories = createRepositories({ db: sqliteClient.getDb() });
        const settingsService = createSettingsService({
            store: new Store<Record<string, unknown>>({ name: 'whisper-settings', defaults: { users: {} } }),
            repository: repositories.settings,
            currentUser: auth.currentUser,
            windows,
        });
        provideLiveSettings(settingsService);
        const shortcutsService = createShortcutsService({ globalShortcut, windows, ask: askService });

        registerSettingsIpc({ settingsService });
        registerShortcutsIpc({ shortcutsService });
        featureBridge.initialize({ auth, settingsService });
        windowBridge.initialize();

        // Initialize listen service
        listenService.initialize();

        // Start web server and create windows ONLY after all initializations are successful
        dashboardUrl = await startDashboard({ auth, repositories, settingsService });
        log.info({ dashboardUrl }, 'Dashboard listening');

        createWindows({ shortcuts: shortcutsService });
        app.on('activate', () => {
            if (windows.openWindowNames().length === 0) {
                createWindows({ shortcuts: shortcutsService });
            }
        });

        // Bootstrap recovery check AFTER windows are created (so header can receive notification)
        void (async () => {
            try {
                log.info('Starting recovery bootstrap');
                await listenService.bootstrapRecovery();
                log.info('Recovery bootstrap complete');
            } catch (err) {
                log.error({ err }, 'Recovery bootstrap failed');
            }
        })();
    } catch (err) {
        log.error({ err }, 'Database initialization failed - some features may not work');
        dialog.showErrorBox(
            'Application Error',
            'A critical error occurred during startup. Some features might be disabled. Please restart the application.'
        );
    }

    // initAutoUpdater should be called after auth is initialized
    void initAutoUpdater();

    // Process any pending deep link after everything is initialized
    if (pendingDeepLinkUrl) {
        protocolLog.info({ url: pendingDeepLinkUrl }, 'Processing pending URL');
        void handleCustomUrl(pendingDeepLinkUrl);
        pendingDeepLinkUrl = null;
    }
});

app.on('before-quit', async event => {
    // Prevent infinite loop by checking if shutdown is already in progress
    if (isShuttingDown) {
        shutdownLog.info('Shutdown already in progress, allowing quit');
        return;
    }

    shutdownLog.info('App is about to quit. Starting graceful shutdown');

    // Set shutdown flag to prevent infinite loop
    isShuttingDown = true;

    // Prevent immediate quit to allow graceful shutdown
    event.preventDefault();

    try {
        // 1. Stop audio capture first (immediate) - don't end session, preserve for recovery
        await listenService.stopAudioCapture();
        shutdownLog.info('Audio capture stopped');

        // NOTE: Don't end sessions on app close - preserve them for crash recovery
        // Sessions are only ended when user explicitly clicks "Done" or signs out

        // Close database connections (final cleanup)
        try {
            databaseInitializer.close();
            shutdownLog.info('Database connections closed');
        } catch (closeError) {
            shutdownLog.warn({ err: closeError }, 'Error closing database');
        }

        shutdownLog.info('Graceful shutdown completed successfully');
    } catch (error) {
        shutdownLog.error({ err: error }, 'Error during graceful shutdown');
        // Continue with shutdown even if there were errors
    } finally {
        // Actually quit the app now
        shutdownLog.info('Exiting application');
        app.exit(0); // Use app.exit() instead of app.quit() to force quit
    }
});

async function handleCustomUrl(rawUrl: string) {
    try {
        customUrlLog.info({ url: rawUrl }, 'Processing URL');

        // Validate and clean URL
        if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.startsWith('whisper://')) {
            customUrlLog.error({ url: rawUrl }, 'Invalid URL format');
            return;
        }

        // Clean up URL by removing problematic characters
        const url = rawUrl.replace(/[\\₩]/g, '');
        if (url !== rawUrl) {
            customUrlLog.info({ from: rawUrl, to: url }, 'Cleaned URL');
        }

        if (!auth) {
            // A second instance can pass a link while startup is still restoring the session.
            customUrlLog.info({ url }, 'Auth not started, keeping the URL for after startup');
            pendingDeepLinkUrl = url;
            return;
        }

        const urlObj = new URL(url);
        const action = urlObj.hostname;
        const params = Object.fromEntries(urlObj.searchParams);

        customUrlLog.info({ action, params }, 'Custom URL action');

        switch (action) {
            case 'login':
            case 'auth-success':
                await handleWebappAuthCallback({ auth, params });
                break;
            case 'personalize':
                handlePersonalizeFromUrl(params);
                break;
            default: {
                if (windows.focus({ window: 'header' })) {
                    if (!dashboardUrl) {
                        customUrlLog.warn({ action }, 'Dashboard not started, not navigating');
                        return;
                    }
                    const targetUrl = `${dashboardUrl}/${action}`;
                    customUrlLog.info({ targetUrl }, 'Navigating webview');
                    windows.loadUrl({ window: 'header', url: targetUrl });
                }
            }
        }
    } catch (error) {
        customUrlLog.error({ err: error }, 'Error parsing URL');
    }
}

async function handleWebappAuthCallback({ auth, params }: { auth: Auth; params: Record<string, string> }) {
    const { sessionUuid, uid, email, displayName } = params;

    authLog.info({ params }, 'Deep link callback received');

    if (!sessionUuid) {
        authLog.error('Webapp auth callback is missing session UUID');
        return;
    }

    authLog.info('Received session UUID from deep link, validating session');

    try {
        // Prepare user data from deep link parameters if available
        let deepLinkUser: DeepLinkUser | null = null;
        if (uid && email) {
            deepLinkUser = {
                uid: uid,
                email: email,
                displayName: displayName ? decodeURIComponent(displayName) : 'User',
            };
            authLog.info({ deepLinkUser }, 'Using user data from deep link');
        }

        // The user-change notice tells the windows (broadcastUserState).
        await auth.completeSignIn({ sessionUuid, deepLinkUser });

        authLog.info({ sessionUuid }, 'Signed in with session UUID');

        // Focus the app window
        if (!windows.focus({ window: 'header' })) {
            authLog.error('Header window not found after auth callback');
        }
    } catch (error) {
        authLog.error({ err: error }, 'Error during session validation or sign-in');
        // The UI will not change, and the user can try again.
        windows.send({ window: 'header', channel: 'auth-failed', args: [{ message: errorMessage(error) }] });
    }
}

function handlePersonalizeFromUrl(params: Record<string, string>) {
    customUrlLog.info({ params }, 'Personalize params');

    if (windows.focus({ window: 'header' })) {
        if (!dashboardUrl) {
            customUrlLog.warn('Dashboard not started, not navigating to personalize');
            return;
        }
        const personalizeUrl = `${dashboardUrl}/settings`;
        customUrlLog.info({ personalizeUrl }, 'Navigating to personalize page');
        windows.loadUrl({ window: 'header', url: personalizeUrl });
    } else {
        customUrlLog.error('Header window not found for personalize');
    }
}

// Tells every open window who is signed in, each time the user changes. On sign-out it also clears
// the dashboard's copy of the user in localStorage and reloads the window. Nothing is written to
// localStorage on sign-in: the dashboard reads the user from `/api/...`.
function broadcastUserState(user: CurrentUser) {
    const userState = toUserState(user);
    authLog.info({ uid: userState.currentUserId, isLoggedIn: userState.isLoggedIn }, 'Broadcasting user state change');

    for (const window of windows.openWindowNames()) {
        windows.send({ window, channel: 'user-state-changed', args: [userState] });
        if (userState.isLoggedIn) continue;

        authLog.info({ window }, 'Clearing user from local webapp localStorage');
        windows
            .executeJavaScript({
                window,
                code: `
                    try {
                        localStorage.removeItem('whisper_user');
                        window.dispatchEvent(new Event('userInfoChanged'));
                        console.log('🗑️ Local webapp user data cleared (unauthenticated)');
                    } catch (error) {
                        console.error('❌ Failed to clear user from localStorage:', error);
                    }
                `,
            })
            .catch((error: unknown) => {
                authLog.info({ window, error: errorMessage(error) }, 'Failed to execute localStorage clear script');
            });
        // Redirect/reload to a neutral state
        try {
            windows.reload({ window });
        } catch (error) {
            authLog.warn({ window, error: errorMessage(error) }, 'Failed to reload window after logout');
        }
    }
}

// Serves the dashboard (its pages and `/api/...`) on one port, and returns its address.
async function startDashboard({
    auth,
    repositories,
    settingsService,
}: {
    auth: Auth;
    repositories: Repositories;
    settingsService: Pick<SettingsService, 'notifyPresetUpdate'>;
}): Promise<string | null> {
    webLog.info({ nodeEnv: env.NODE_ENV }, 'Starting web stack');

    const staticDir = app.isPackaged ? path.join(process.resourcesPath, 'out') : path.join(__dirname, '..', '..', 'whisper_web', 'out');

    if (!fs.existsSync(staticDir)) {
        webLog.error({ staticDir }, "Frontend build directory not found. Run 'pnpm run build:web' first.");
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
        log: webLog,
        staticDir,
    });
    const stack = await startWebStack({ app: webApp });
    app.once('before-quit', () => void stack.close());

    // Until the dashboard's typed client (ticket 10): the four variables today's code reads, all on the one origin.
    process.env.whisper_API_PORT = String(stack.port);
    process.env.whisper_API_URL = stack.url;
    process.env.whisper_WEB_PORT = String(stack.port);
    process.env.whisper_WEB_URL = stack.url;

    webLog.info({ url: stack.url, staticDir }, 'Dashboard and API served on one port');
    return stack.url;
}

// Auto-update initialization
async function initAutoUpdater() {
    if (env.NODE_ENV === 'development') {
        updaterLog.info('Development environment, skipping auto-updater');
        return;
    }

    try {
        await autoUpdater.checkForUpdates();
        autoUpdater.on('update-available', (info: UpdateInfo) => {
            updaterLog.info({ info }, 'Update available, downloading');
            // Broadcast to all windows
            windows.broadcast({
                channel: 'app:update-available',
                args: [{ version: info.version, releaseDate: info.releaseDate, releaseName: info.releaseName }],
            });
            void autoUpdater.downloadUpdate();
        });
        // Kept bug (4a-2): this listener read `(event, releaseNotes, releaseName, date, url)`, but
        // electron-updater passes only the event, so the version, date and name it sent were undefined.
        autoUpdater.on('update-downloaded', event => {
            updaterLog.info({ event }, 'Update downloaded');
            // Broadcast to all windows
            windows.broadcast({ channel: 'app:update-downloaded', args: [{ version: undefined, releaseDate: undefined, releaseName: undefined }] });
            // Don't show dialog automatically - let UI handle it
        });
        autoUpdater.on('error', err => {
            updaterLog.error({ err }, 'Error in auto-updater');
        });
    } catch (err) {
        updaterLog.error({ err }, 'Error initializing auto-updater');
    }
}
