// First import, so `.env` is loaded before any other module reads `process.env`.
import 'dotenv/config';
// Then the environment, parsed once: a wrong value stops startup here with the variable's name.
import { env } from './config/env';

import { app, dialog, desktopCapturer, globalShortcut, session, shell, type Streams } from 'electron';
import Store from 'electron-store';
import path from 'node:path';
import fs from 'node:fs';
import { autoUpdater } from 'electron-updater';
import { startAutoUpdate } from './autoUpdate';
import { setupDeepLinks } from './deepLinks';
import { createWindows, windows } from './window/windowManager';
import databaseInitializer from './db/databaseInitializer';
import sqliteClient from './db/sqliteClient';
import { createRepositories, type Repositories } from './db/createRepositories';
import { createAskService } from './ask/askService';
import { registerAskIpc } from './ask/askIpc';
import { captureScreenshot } from './ask/screenCapture';
import { createLlmClient } from './llm/llmClient';
import { startAuth, userIdOf, type Auth, type CurrentUser } from './auth/auth';
import { toUserState } from './auth/userState';
import { createSettingsService, type SettingsService } from './settings/settingsService';
import { registerSettingsIpc } from './settings/settingsIpc';
import { createShortcutsService } from './shortcuts/shortcutsService';
import { registerShortcutsIpc } from './shortcuts/shortcutsIpc';
import config from './config/config';
import { createListenService, type ListenService } from './listen/listenService';
import { registerListenIpc } from './listen/listenIpc';
import { createSttService } from './listen/stt/sttService';
import { createSummaryService } from './listen/summary/summaryService';
import { errorMessage } from './logger/errors';
import { logger } from './logger/logger';
import featureBridge from './bridge/featureBridge';
import windowBridge from './bridge/windowBridge';
import { createWebApp } from './webStack/webApp';
import { startWebStack } from './webStack/webStack';

const log = logger.child({ module: 'Main' });
const shutdownLog = logger.child({ module: 'Shutdown' });
const webLog = logger.child({ module: 'WebStack' });
const authLog = logger.child({ module: 'Auth' });

// The app name and the single-instance lock are set by ./entry before this module loads.

// Protocol registration and link listeners start now, after the single-instance lock (./entry), so
// second-instance events are caught. Links that come before startup finishes wait for `deepLinks.start`.
const deepLinks = setupDeepLinks({
    app,
    windows,
    platform: process.platform,
    argv: process.argv,
    execPath: process.execPath,
    defaultApp: Boolean(process.defaultApp),
});

let isShuttingDown = false; // Flag to prevent infinite shutdown loop
// Built by the composition root once the database is open; the quit handler stops its audio.
let listenService: ListenService | null = null;

void app.whenReady().then(async () => {
    startAutoUpdate({
        updater: autoUpdater,
        windows,
        currentVersion: app.getVersion(),
        releaseUrl: 'https://github.com/ThanosKa/whisper-desktop/releases/latest',
        isDevelopment: env.NODE_ENV === 'development',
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

        // The composition root: each service is built here, in dependency order, from what it
        // needs, and each feature registers its own IPC channels.
        const repositories = createRepositories({ db: sqliteClient.getDb() });
        const auth = await startAuth({
            store: new Store<Record<string, unknown>>({ name: 'auth-session' }),
            apiBaseUrl: env.API_BASE_URL,
            fetch: (input, init) => fetch(input, init),
            openBrowser: url => shell.openExternal(url),
            users: repositories.user,
            sessions: repositories.session,
        });
        auth.subscribe(broadcastUserState);
        const llm = createLlmClient({ apiBaseUrl: env.API_BASE_URL, currentUser: auth.currentUser });

        const settingsService = createSettingsService({
            store: new Store<Record<string, unknown>>({ name: 'whisper-settings', defaults: { users: {} } }),
            repository: repositories.settings,
            currentUser: auth.currentUser,
            windows,
        });
        const listen = createListenService({
            sttService: createSttService({
                relayUrl: env.STT_RELAY_URL ?? config.get('sttRelayUrl'),
                maxUtteranceChars: Math.max(0, config.get('maxUtteranceChars')),
                languageOverride: env.OPENAI_TRANSCRIBE_LANG,
                systemAudioPath,
                currentUser: auth.currentUser,
                windows,
            }),
            summaryService: createSummaryService({
                llm,
                sessions: repositories.session,
                summaries: repositories.summary,
                presets: settingsService,
                windows,
                triggers: { analysisStep: config.get('analysisStep'), recapStep: config.get('recapStep'), smartTrigger: config.get('smartTrigger') },
            }),
            repositories,
            settings: settingsService,
            llm,
            windows,
            currentUser: auth.currentUser,
        });
        listenService = listen;
        const askService = createAskService({
            repositories,
            llm,
            windows,
            currentUser: auth.currentUser,
            listenHistory: listen,
            captureScreen: () => captureScreenshot({ windows }),
        });
        const shortcutsService = createShortcutsService({ globalShortcut, windows, ask: askService });

        registerSettingsIpc({ settingsService });
        registerShortcutsIpc({ shortcutsService });
        registerAskIpc({ askService });
        registerListenIpc({ listenService: listen, settingsService });
        featureBridge.initialize({ auth });
        windowBridge.initialize({ dashboardUrl: () => dashboardUrl });

        // Start web server and create windows ONLY after all initializations are successful
        // The dashboard's address; `null` when its build is missing and startup quits.
        const dashboardUrl = await startDashboard({ auth, repositories, settingsService });
        log.info({ dashboardUrl }, 'Dashboard listening');

        createWindows({ shortcuts: shortcutsService, ask: askService });
        app.on('activate', () => {
            if (windows.openWindowNames().length === 0) {
                createWindows({ shortcuts: shortcutsService, ask: askService });
            }
        });

        // Links that arrived during startup are handled now.
        deepLinks.start({ auth, dashboardUrl });

        // Bootstrap recovery check AFTER windows are created (so header can receive notification)
        void (async () => {
            try {
                log.info('Starting recovery bootstrap');
                await listen.bootstrapRecovery();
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
        await listenService?.stopAudioCapture();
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


// Where the SystemAudioDump binary is, in the packaged app and in development.
function systemAudioPath(): string {
    return app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar.unpacked', 'src', 'renderer', 'assets', 'SystemAudioDump')
        : path.join(app.getAppPath(), 'src', 'renderer', 'assets', 'SystemAudioDump');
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

    webLog.info({ url: stack.url, staticDir }, 'Dashboard and API served on one port');
    return stack.url;
}
