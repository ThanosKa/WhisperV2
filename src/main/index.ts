// First import, so `.env` is loaded before any other module reads `process.env`.
import 'dotenv/config';
// Then the environment, parsed once: a wrong value stops startup here with the variable's name.
import { env } from './config/env';

import { app, desktopCapturer, dialog, globalShortcut, session, shell, systemPreferences } from 'electron';
import Store from 'electron-store';
import { autoUpdater } from 'electron-updater';
import { startAutoUpdate } from './autoUpdate';
import { setupDeepLinks } from './deepLinks';
import { createWindows, windows } from './window/windowManager';
import databaseInitializer from './db/databaseInitializer';
import sqliteClient from './db/sqliteClient';
import { createRepositories } from './db/createRepositories';
import { createAskService } from './ask/askService';
import { captureScreenshot } from './ask/screenCapture';
import { createLlmClient } from './llm/llmClient';
import { startAuth } from './auth/auth';
import { createPermissionService } from './permissions/permissionService';
import { createSettingsService } from './settings/settingsService';
import { createShortcutsService } from './shortcuts/shortcutsService';
import config from './config/config';
import { createListenService, type ListenService } from './listen/listenService';
import { handleDisplayMediaRequests, systemAudioPath } from './listen/audioSources';
import { createSttService } from './listen/stt/sttService';
import { createSummaryService } from './listen/summary/summaryService';
import { logger } from './logger/logger';
import { registerIpc } from './registerIpc';
import { startDashboard } from './webStack/startDashboard';

// The composition root and the app's lifecycle (ready, activate, quit). Every service is built here,
// once, in dependency order; no other file builds one. The app name and the single-instance lock
// are set by ./entry before this module loads.

const log = logger.child({ module: 'Main' });
const shutdownLog = logger.child({ module: 'Shutdown' });

const isDevelopment = env.NODE_ENV === 'development';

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
        isDevelopment,
    });
    handleDisplayMediaRequests({ session: session.defaultSession, desktopCapturer, windows });

    try {
        await databaseInitializer.initialize();
        log.info('Database initialized');

        const repositories = createRepositories({ db: sqliteClient.getDb() });
        const auth = await startAuth({
            store: new Store<Record<string, unknown>>({ name: 'auth-session' }),
            apiBaseUrl: env.API_BASE_URL,
            fetch: (input, init) => fetch(input, init),
            openBrowser: url => shell.openExternal(url),
            users: repositories.user,
            sessions: repositories.session,
        });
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

        // The dashboard's address; `null` when its build is missing and startup quits.
        const dashboardUrl = await startDashboard({ auth, repositories, settingsService });
        log.info({ dashboardUrl }, 'Dashboard listening');

        // Every channel, and the user notice to the windows, before the first window opens.
        registerIpc({
            quit: () => app.quit(),
            auth,
            windows,
            permissionService: createPermissionService({ systemPreferences, shell, desktopCapturer, platform: process.platform }),
            updater: autoUpdater,
            isDevelopment,
            settingsService,
            shortcutsService,
            askService,
            listenService: listen,
            dashboardUrl,
        });

        createWindows({ shortcuts: shortcutsService, ask: askService });
        app.on('activate', () => {
            if (windows.openWindowNames().length === 0) {
                createWindows({ shortcuts: shortcutsService, ask: askService });
            }
        });

        // Links that arrived during startup are handled now.
        deepLinks.start({ auth, dashboardUrl });

        // Recovery runs after the windows exist, so the header can be told about a stranded session.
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
