import { app } from 'electron';
import path from 'path';
import { z } from 'zod';
import { createSttService, type AudioContent, type Speaker } from './stt/sttService';
import { createSummaryService, type AnalysisContext } from './summary/summaryService';
import { userIdOf } from '../auth/auth';
import { currentUser } from '../auth/liveAuth';
import config from '../config/config';
import { env } from '../config/env';
import { liveRepositories } from '../db/liveRepositories';
import type { SessionRow } from '../db/repositories/session';
import type { TranscriptRow } from './stt/sttRepository';
import type { Insight } from './summary/insightsRepository';
import * as llmClient from '../llm/llmClient';
import { liveSettings } from '../settings/liveSettings';
import { windows } from '../window/windowManager';
import { logger } from '../logger/logger';
import type { SessionId } from '../../shared/sessionId';
import { ListenButtonTextSchema, type EventArgs, type EventChannel, type Outcome, type RecoveryAction } from '../../shared/ipc';
import { errorMessage } from '../logger/errors';

const log = logger.child({ module: 'ListenService' });

const STT_MAX_RETRY = 10;
const STT_RETRY_DELAY_MS = 300; // 0.3 seconds

// The meeting summary WhisperAPP's `comprehensive_summary` profile answers with, as JSON.
const ComprehensiveSummarySchema = z.object({
    title: z.string().nullish(),
    summary: z.string().nullish(),
    key_topics: z.unknown().optional(),
    action_items: z.unknown().optional(),
});

type ComprehensiveSummary = z.infer<typeof ComprehensiveSummarySchema>;

// A listen session left open by a crash, found at startup.
export type StrandedSession = { session: SessionRow; transcripts: TranscriptRow[]; insights: Insight[] };

export type StrandedSessionInfo = { id: SessionId; title: string; started_at: number | null };

// Some handlers answer success with `error: null`, which the wire keeps.
export type HandlerResult = Outcome<{ error?: null }>;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Where the SystemAudioDump binary is, in the packaged app and in development.
const systemAudioPath = () =>
    app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar.unpacked', 'src', 'renderer', 'assets', 'SystemAudioDump')
        : path.join(app.getAppPath(), 'src', 'renderer', 'assets', 'SystemAudioDump');

// Until ticket 08 builds Listen in the composition root, Listen builds its STT and summary services
// here, from the live stop-gaps (`liveAuth`, `liveRepositories`, `liveSettings`), read at call time.
function createListenParts() {
    return {
        sttService: createSttService({
            relayUrl: env.STT_RELAY_URL ?? config.get('sttRelayUrl'),
            maxUtteranceChars: Math.max(0, config.get('maxUtteranceChars')),
            languageOverride: env.OPENAI_TRANSCRIBE_LANG,
            systemAudioPath,
            currentUser,
            windows,
        }),
        summaryService: createSummaryService({
            llm: llmClient,
            sessions: { touch: id => liveRepositories().session.touch(id) },
            summaries: {
                saveSummary: summary => liveRepositories().summary.saveSummary(summary),
                saveInsight: insight => liveRepositories().summary.saveInsight(insight),
            },
            presets: { getPresets: () => liveSettings().getPresets() },
            windows,
            triggers: { analysisStep: config.get('analysisStep'), recapStep: config.get('recapStep'), smartTrigger: config.get('smartTrigger') },
        }),
    };
}

class ListenService {
    private readonly parts = createListenParts();
    sttService = this.parts.sttService;
    summaryService = this.parts.summaryService;
    currentSessionId: SessionId | null = null;
    isInitializingSession = false;
    strandedSession: StrandedSession | null = null;
    isRecoveryDismissed = false;

    constructor() {
        this.setupServiceCallbacks();
        log.info('Service instance created');
    }

    setupServiceCallbacks(): void {
        // STT service callbacks
        this.sttService.setCallbacks({
            onTranscriptionComplete: ({ speaker, text }) => {
                void this.handleTranscriptionComplete({ speaker, text });
            },
            onQuotaExceeded: resetAt => {
                void this.handleSttQuotaExceeded(resetAt);
            },
        });
    }

    sendToRenderer<C extends EventChannel>({ channel, args }: { channel: C; args: EventArgs[C] }): void {
        windows.send({ window: 'listen', channel, args });
    }

    async findStrandedSession(): Promise<StrandedSession | null> {
        try {
            const uid = userIdOf(currentUser());
            if (!uid) {
                log.info('Recovery: no user, skipping check');
                return null;
            }

            const session = liveRepositories().session.findLatestUnfinishedListen({ userId: uid });
            if (!session) {
                log.info({ uid }, 'Recovery: no unfinished sessions');
                return null;
            }

            const transcripts = await liveRepositories().stt.getAllTranscriptsBySessionId(session.id);
            if (!transcripts || transcripts.length === 0) {
                log.info({ uid, sessionId: session.id }, 'Recovery: session found but no transcripts');
                return null;
            }

            const allInsights = liveRepositories().summary.getAllInsightsBySessionId(session.id);

            log.info(
                { uid, sessionId: session.id, transcripts: transcripts.length, insightRounds: allInsights?.length || 0 },
                'Recovery: found stranded session'
            );
            return { session, transcripts, insights: allInsights };
        } catch (err) {
            log.error({ err }, 'Recovery: failed to look for a stranded session');
            return null;
        }
    }

    async bootstrapRecovery(): Promise<void> {
        log.info('Recovery: bootstrap starting');
        this.strandedSession = await this.findStrandedSession();
        if (this.strandedSession && !this.isRecoveryDismissed) {
            log.info({ sessionId: this.strandedSession.session.id }, 'Recovery: notifying header');
            this.notifyHeaderOfStrandedSession(this.strandedSession.session);
        }
    }

    notifyHeaderOfStrandedSession(session: SessionRow): void {
        windows.send({
            window: 'header',
            channel: 'listen:stranded-session-detected',
            args: [
                {
                    id: session.id,
                    title: session.title || 'Untitled Session',
                    started_at: session.started_at,
                },
            ],
        });
    }

    getStrandedSessionInfo(): StrandedSessionInfo | null {
        if (!this.strandedSession?.session) {
            return null;
        }
        const { id, title, started_at } = this.strandedSession.session;
        return {
            id,
            title: title || 'Untitled Session',
            started_at,
        };
    }

    initialize(): void {
        // IPC handlers are set up in featureBridge.ts
        log.info('Initialized and ready');
    }

    // The IPC schema already limits the text to the header's buttons; this parses it again so main's
    // own callers get the same check.
    async handleListenRequest(listenButtonText: string): Promise<void> {
        const sendResultToHeader = (result: EventArgs['listen:changeSessionResult'][0]) => {
            windows.send({ window: 'header', channel: 'listen:changeSessionResult', args: [result] });
        };
        const sendSessionState = (state: EventArgs['session-state-changed'][0]) => {
            windows.send({ window: 'listen', channel: 'session-state-changed', args: [state] });
        };

        try {
            let nextStatus = null;
            const button = ListenButtonTextSchema.safeParse(listenButtonText);
            if (!button.success) throw new Error(`[ListenService] unknown listenButtonText: ${listenButtonText}`);
            switch (button.data) {
                case 'Listen':
                    log.info({ sessionId: this.currentSessionId }, 'changeSession to "Listen"');

                    // Guard: Block if stranded session exists and not dismissed
                    if (this.strandedSession && !this.isRecoveryDismissed) {
                        log.info({ strandedSessionId: this.strandedSession.session.id }, 'Blocking Listen: stranded session must be resolved');
                        this.notifyHeaderOfStrandedSession(this.strandedSession.session);
                        nextStatus = 'beforeSession';
                        sendResultToHeader({ success: false, nextStatus });
                        return;
                    }

                    if (this.isSessionActive()) {
                        windows.setVisibility({ window: 'listen', visible: true });
                        setTimeout(() => {
                            try {
                                const history = this.getConversationHistory();
                                this.sendToRenderer({ channel: 'listen:sync-conversation-history', args: [history] });
                            } catch (e) {
                                log.warn({ err: e, sessionId: this.currentSessionId }, 'Failed to sync conversation history');
                            }
                        }, 100);
                        sendSessionState({ isActive: true, mode: 'start' });
                        nextStatus = 'inSession';
                    } else {
                        const initOk = await this.initializeSession();
                        if (initOk) {
                            windows.setVisibility({ window: 'listen', visible: true });
                            sendSessionState({ isActive: true, mode: 'start' });
                            nextStatus = 'inSession';
                        } else {
                            // Initialization failed: do not flip UI to inSession, keep as beforeSession
                            nextStatus = 'beforeSession';
                            // Notify header about failure immediately and exit success path
                            sendResultToHeader({ success: false, nextStatus });
                            return;
                        }
                    }
                    break;

                case 'Stop':
                    log.info({ sessionId: this.currentSessionId }, 'changeSession to "Stop"');
                    await this.pauseSession();
                    sendSessionState({ isActive: false, mode: 'pause' });
                    nextStatus = 'paused';
                    break;

                case 'Resume':
                    log.info({ sessionId: this.currentSessionId }, 'changeSession to "Resume"');
                    await this.resumeSession();
                    sendSessionState({ isActive: true, mode: 'resume' });
                    nextStatus = 'inSession';
                    break;

                case 'Done':
                    log.info({ sessionId: this.currentSessionId }, 'changeSession to "Done"');
                    await this.closeSession();
                    windows.setVisibility({ window: 'listen', visible: false });
                    sendSessionState({ isActive: false, mode: 'end' });
                    this.summaryService.resetConversationHistory();
                    nextStatus = 'beforeSession';
                    break;
            }

            sendResultToHeader({ success: true, nextStatus });
        } catch (error) {
            log.error({ err: error, sessionId: this.currentSessionId, listenButtonText }, 'Listen request failed');
            sendResultToHeader({ success: false });
            throw error;
        }
    }

    async handleTranscriptionComplete({ speaker, text }: { speaker: Speaker; text: string }): Promise<void> {
        const trimmedText = text.trim();
        const sessionId = this.currentSessionId;
        if (trimmedText.length < 3) {
            log.info({ sessionId, speaker, chars: trimmedText.length }, 'Skipping very short transcription');
            return; // Pre-filter short noise before DB or analysis
        }

        log.info({ sessionId, speaker, chars: trimmedText.length }, 'Forwarding meaningful utterance');

        // Save to database
        await this.saveConversationTurn({ speaker, transcription: trimmedText });

        // Add to summary service for analysis
        void this.summaryService.addConversationTurn({ speaker, text: trimmedText });
    }

    async handleSttQuotaExceeded(resetAt: string): Promise<void> {
        log.info({ sessionId: this.currentSessionId, resetAt }, 'STT quota exceeded');

        // Stop audio capture
        this.sendToRenderer({ channel: 'change-listen-capture-state', args: [{ status: 'stop' }] });

        // Close STT sessions (but don't call closeSessions which would end the DB session)
        try {
            await this.sttService.closeSessions();
            await this.stopMacOSAudioCapture();
        } catch (err) {
            log.error({ err, sessionId: this.currentSessionId }, 'Failed to stop audio on quota exceeded');
        }

        // Notify header window
        windows.send({ window: 'header', channel: 'stt:quotaExceeded', args: [{ resetAt }] });
        windows.send({
            window: 'header',
            channel: 'listen:changeSessionResult',
            args: [
                {
                    success: false,
                    nextStatus: 'beforeSession',
                    error: 'STT_AUDIO_QUOTA_EXCEEDED',
                },
            ],
        });

        // Notify listen window (for SttView to show quota exceeded message)
        windows.send({ window: 'listen', channel: 'stt:quotaExceeded', args: [{ resetAt }] });
        windows.send({ window: 'listen', channel: 'session-state-changed', args: [{ isActive: false, mode: 'quotaExceeded' }] });
    }

    async saveConversationTurn({ speaker, transcription }: { speaker: Speaker; transcription: string }): Promise<void> {
        if (!this.currentSessionId) {
            log.error({ speaker }, 'Cannot save turn: no active session id');
            return;
        }
        if (transcription.trim() === '') return;

        try {
            await liveRepositories().session.touch(this.currentSessionId);
            await liveRepositories().stt.addTranscript({
                sessionId: this.currentSessionId,
                speaker: speaker,
                text: transcription.trim(),
            });
            log.info({ sessionId: this.currentSessionId, speaker }, 'Saved transcript');
        } catch (error) {
            log.error({ err: error, sessionId: this.currentSessionId }, 'Failed to save transcript');
        }
    }

    async initializeNewSession(): Promise<boolean> {
        try {
            this.currentSessionId = await liveRepositories().session.getOrCreateActive({ userId: userIdOf(currentUser()), requestedType: 'listen' });
            log.info({ sessionId: this.currentSessionId }, 'Listen session ensured');

            // Set session ID for summary service
            this.summaryService.setSessionId({ sessionId: this.currentSessionId });

            // Reset conversation history
            this.summaryService.resetConversationHistory();

            // Apply persisted analysis preset selection (Phase 1)
            try {
                const currentSettings = await liveSettings().getSettings();
                await this.summaryService.setAnalysisPreset({ presetId: currentSettings?.analysisPresetId || 'meetings' });
            } catch (e) {
                log.warn({ err: e, sessionId: this.currentSessionId }, 'Failed to apply saved analysis preset');
            }

            log.info({ sessionId: this.currentSessionId }, 'New conversation session started');
            return true;
        } catch (error) {
            log.error({ err: error }, 'Failed to initialize new session in DB');
            this.currentSessionId = null;
            return false;
        }
    }

    // Connects the relay, trying again a few times; throws when every attempt failed.
    async connectSttWithRetry({ language, failure }: { language: string; failure: string }): Promise<void> {
        for (let attempt = 1; attempt <= STT_MAX_RETRY; attempt++) {
            try {
                await this.sttService.initializeSttSessions({ language });
                return;
            } catch (err) {
                log.warn({ err, attempt, sessionId: this.currentSessionId }, 'STT connection attempt failed');
                if (attempt < STT_MAX_RETRY) {
                    await sleep(STT_RETRY_DELAY_MS);
                }
            }
        }
        throw new Error(failure);
    }

    async initializeSession(language = 'en'): Promise<boolean> {
        if (this.isInitializingSession) {
            log.info('Session initialization already in progress');
            return false;
        }

        this.isInitializingSession = true;

        try {
            // Initialize database session
            const sessionInitialized = await this.initializeNewSession();
            if (!sessionInitialized) {
                throw new Error('Failed to initialize database session');
            }

            await this.connectSttWithRetry({ language, failure: 'STT init failed after retries' });

            log.info({ sessionId: this.currentSessionId }, 'Listen service initialized');

            this.sendToRenderer({ channel: 'change-listen-capture-state', args: [{ status: 'start' }] });

            return true;
        } catch (error) {
            log.error({ err: error, sessionId: this.currentSessionId }, 'Failed to initialize listen service');
            return false;
        } finally {
            this.isInitializingSession = false;
        }
    }

    async sendMicAudioContent({ data, mimeType }: AudioContent): Promise<void> {
        return await this.sttService.sendMicAudioContent({ data, mimeType });
    }

    async startMacOSAudioCapture(): Promise<boolean> {
        if (process.platform !== 'darwin') {
            throw new Error('macOS audio capture only available on macOS');
        }
        return await this.sttService.startMacOSAudioCapture();
    }

    async stopMacOSAudioCapture(): Promise<void> {
        this.sttService.stopMacOSAudioCapture();
    }

    isSessionActive(): boolean {
        return this.sttService.isSessionActive();
    }

    async stopAudioCapture(): Promise<void> {
        // Stop audio without ending session (for app shutdown/crash recovery)
        try {
            this.sendToRenderer({ channel: 'change-listen-capture-state', args: [{ status: 'stop' }] });
            await this.sttService.closeSessions();
            await this.stopMacOSAudioCapture();
        } catch (err) {
            log.error({ err, sessionId: this.currentSessionId }, 'Failed to stop audio capture');
        }
    }

    async closeSession(): Promise<{ success: true } | { success: false; error: string }> {
        try {
            this.sendToRenderer({ channel: 'change-listen-capture-state', args: [{ status: 'stop' }] });
            // Close STT sessions
            await this.sttService.closeSessions();

            await this.stopMacOSAudioCapture();

            // End database session
            if (this.currentSessionId) {
                const endedSessionId = this.currentSessionId;
                await liveRepositories().session.end(endedSessionId);
                log.info({ sessionId: endedSessionId }, 'Session ended');

                // Fire-and-forget: generate comprehensive summary with full transcript
                // This provides: title, summary, key_topics, action_items - everything we need
                void (async () => {
                    try {
                        await this._generateAndSaveComprehensiveSummary(endedSessionId);
                    } catch (e) {
                        log.warn({ err: e, sessionId: endedSessionId }, 'Failed to generate comprehensive summary');
                    }
                })();
            }

            // Reset state
            this.currentSessionId = null;

            log.info('Listen service session closed');
            return { success: true };
        } catch (error) {
            log.error({ err: error, sessionId: this.currentSessionId }, 'Failed to close listen session');
            return { success: false, error: errorMessage(error) };
        }
    }

    async pauseSession(): Promise<{ success: true } | { success: false; error: string }> {
        try {
            this.sendToRenderer({ channel: 'change-listen-capture-state', args: [{ status: 'stop' }] });
            // Do not close STT sessions on pause; keep websockets alive for fast resume
            await this.stopMacOSAudioCapture();

            // Do NOT end database session; keep currentSessionId so Ask can attach.
            log.info({ sessionId: this.currentSessionId }, 'Session paused (not ended)');
            return { success: true };
        } catch (error) {
            log.error({ err: error, sessionId: this.currentSessionId }, 'Failed to pause listen session');
            return { success: false, error: errorMessage(error) };
        }
    }

    async resumeSession(): Promise<{ success: true } | { success: false; error: string }> {
        try {
            // Resume local capture; STT sockets remain active from pause
            this.sendToRenderer({ channel: 'change-listen-capture-state', args: [{ status: 'start' }] });
            return { success: true };
        } catch (error) {
            log.error({ err: error, sessionId: this.currentSessionId }, 'Failed to resume listen session');
            return { success: false, error: errorMessage(error) };
        }
    }

    getCurrentSessionData() {
        return {
            sessionId: this.currentSessionId,
            conversationHistory: this.summaryService.getConversationHistory(),
            totalTexts: this.summaryService.getConversationHistory().length,
            analysisData: this.summaryService.getCurrentAnalysisData(),
        };
    }

    getConversationHistory(): string[] {
        return this.summaryService.getConversationHistory();
    }

    /** What Ask reads from the running analysis: the profile and preset in use, and its role text. */
    getAnalysisContext(): AnalysisContext {
        return this.summaryService.getCurrentContext();
    }

    async _generateAndSaveComprehensiveSummary(sessionId: SessionId): Promise<void> {
        try {
            // Get the full transcript
            log.info({ sessionId }, 'Looking for transcripts for comprehensive summary');
            const allTranscripts = await liveRepositories().stt.getAllTranscriptsBySessionId(sessionId);
            log.info({ sessionId, transcripts: allTranscripts ? allTranscripts.length : 0 }, 'Found transcripts for comprehensive summary');

            if (!allTranscripts || allTranscripts.length === 0) {
                log.info({ sessionId }, 'No transcripts found for comprehensive summary');
                return;
            }

            // Format the full conversation
            const fullTranscript = allTranscripts.map(t => `${t.speaker || 'Unknown'}: ${t.text || ''}`.trim()).join('\n');

            if (!fullTranscript.trim()) {
                log.info({ sessionId }, 'Empty transcript for comprehensive summary');
                return;
            }

            // Build new payload format for comprehensive summary
            const payload = {
                profile: 'comprehensive_summary',
                userContent: '', // Empty userContent for server-side prompt construction
                context: { transcript: fullTranscript },
            };

            log.info({ sessionId }, 'Generating comprehensive summary');

            const completion = await llmClient.chat(payload);
            const responseText = completion.content.trim();

            // Parse the JSON response
            let summaryData: ComprehensiveSummary;
            try {
                // Extract JSON from markdown code blocks if present
                const jsonString = responseText.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/i)?.[1] ?? responseText;
                summaryData = ComprehensiveSummarySchema.parse(JSON.parse(jsonString));
            } catch (parseError) {
                log.warn({ err: parseError, sessionId }, 'Failed to parse comprehensive summary JSON');
                // Fallback: create basic summary
                summaryData = {
                    title: `Meeting Summary - ${new Date().toLocaleDateString()}`,
                    summary: `Meeting transcript analysis completed. ${allTranscripts.length} conversation turns recorded.`,
                    key_topics: ['Meeting recorded'],
                    action_items: [],
                };
            }

            // Save comprehensive summary to database
            await liveRepositories().summary.saveSummary({
                sessionId: sessionId,
                tldr: summaryData.summary,
                text: responseText, // Store the full LLM response
                bullet_json: JSON.stringify(summaryData.key_topics || []),
                action_json: JSON.stringify(summaryData.action_items || []),
                model: 'comprehensive_summary',
            });
            log.info({ sessionId, profile: 'comprehensive_summary' }, 'Comprehensive summary saved');

            // Update the session title if a better one was generated
            if (summaryData.title && summaryData.title !== 'Meeting Summary') {
                try {
                    await liveRepositories().session.updateTitle({ id: sessionId, title: summaryData.title });
                    log.info({ sessionId, title: summaryData.title, profile: 'comprehensive_summary' }, 'Session title updated');
                } catch (titleError) {
                    log.warn({ err: titleError, sessionId }, 'Could not update session title');
                }
            }
        } catch (err) {
            log.warn({ err, sessionId }, 'Failed to generate and save comprehensive summary');
        }
    }

    // `dismiss` is main's own: the toast sends only `resume` and `finalize`.
    async handleRecoveryAction({ action, sessionId }: { action: RecoveryAction | 'dismiss'; sessionId: string }): Promise<HandlerResult> {
        if (!this.strandedSession || this.strandedSession.session.id !== sessionId) {
            log.warn({ expectedSessionId: this.strandedSession?.session.id, sessionId, action }, 'Recovery action session mismatch');
            return { success: false, error: 'Session mismatch' };
        }

        try {
            switch (action) {
                case 'resume':
                    return await this.resumeStrandedSession();
                case 'finalize':
                    return await this.finalizeStrandedSession();
                case 'dismiss':
                    this.isRecoveryDismissed = true;
                    this.strandedSession = null;
                    return { success: true };
            }
        } catch (err) {
            log.error({ err, sessionId, action }, 'Recovery action failed');
            return { success: false, error: errorMessage(err) };
        }
    }

    async resumeStrandedSession(): Promise<{ success: true }> {
        if (!this.strandedSession) {
            throw new Error('No stranded session to resume');
        }
        const { session, transcripts, insights } = this.strandedSession;

        // Set as current session (DON'T create new one)
        this.currentSessionId = session.id;
        this.summaryService.setSessionId({ sessionId: session.id });

        // Hydrate transcripts WITHOUT triggering analysis
        this.summaryService.hydrateConversation({ transcripts });

        // Hydrate insights if they exist
        const latestInsight = insights.at(-1);
        if (Array.isArray(insights) && latestInsight) {
            log.info(
                {
                    sessionId: session.id,
                    summaryPoints: latestInsight.payload?.summary?.length || 0,
                    actions: latestInsight.payload?.actions?.length || 0,
                },
                'Recovery: hydrating insights'
            );
            this.summaryService.hydrateInsights({ payload: latestInsight.payload });
        } else {
            log.info({ sessionId: session.id }, 'Recovery: no insights to hydrate');
        }

        // Send recovered transcripts to UI
        if (transcripts && transcripts.length > 0 && windows.isOpen({ window: 'listen' })) {
            log.info({ sessionId: session.id, transcripts: transcripts.length }, 'Recovery: sending transcripts to UI');
            transcripts.forEach(t => {
                this.sendToRenderer({
                    channel: 'stt-update',
                    args: [
                        {
                            speaker: t.speaker,
                            text: t.text,
                            isFinal: true,
                            isPartial: false,
                        },
                    ],
                });
            });
            // Force height recalculation after transcripts load (fixes cut-off issue): a manual
            // height adjustment forces the ResizeObserver update.
            setTimeout(() => this.sendToRenderer({ channel: 'force-height-recalc', args: [] }), 200);
        }

        // Notify SummaryView about existing transcripts (fixes "Insights will appear here" placeholder)
        if (transcripts && transcripts.length > 0) {
            const history = transcripts.map(t => ({ speaker: t.speaker, text: t.text }));
            this.sendToRenderer({ channel: 'listen:sync-conversation-history', args: [history] });
        }

        log.info({ sessionId: session.id, transcripts: transcripts.length, hasInsights: !!insights }, 'Resumed stranded session');

        // Clear stranded state
        this.strandedSession = null;
        this.isRecoveryDismissed = false;

        // Re-initialize STT
        await this.connectSttWithRetry({ language: 'en', failure: 'STT resume failed after retries' });

        // Send restored insights to renderer
        const hasListenWindow = windows.isOpen({ window: 'listen' });
        if (Array.isArray(insights) && insights.length > 0 && hasListenWindow) {
            log.info({ sessionId: session.id, insightRounds: insights.length }, 'Recovery: sending insight rounds to UI');
            // Reverse so newest arrives first (matches normal operation)
            [...insights].reverse().forEach(insight => {
                this.sendToRenderer({
                    channel: 'summary-update',
                    args: [
                        {
                            ...insight.payload,
                            presetId: this.summaryService.getCurrentContext().selectedPresetId,
                        },
                    ],
                });
            });
        } else {
            log.info(
                { sessionId: session.id, insightRounds: Array.isArray(insights) ? insights.length : 0, hasWindow: hasListenWindow },
                'Recovery: not sending insights'
            );
        }

        this.sendToRenderer({ channel: 'change-listen-capture-state', args: [{ status: 'start' }] });

        // Notify Listen window that session is active (enables transcription)
        this.sendToRenderer({ channel: 'session-state-changed', args: [{ isActive: true, mode: 'resume' }] });

        // Show listen window
        windows.setVisibility({ window: 'listen', visible: true });

        // Notify header to transition to inSession
        windows.send({ window: 'header', channel: 'listen:changeSessionResult', args: [{ success: true, nextStatus: 'inSession' }] });

        return { success: true };
    }

    async finalizeStrandedSession(): Promise<HandlerResult> {
        if (!this.strandedSession?.session) {
            log.warn('finalizeStrandedSession called without stranded session');
            return { success: false, error: 'No stranded session' };
        }

        const { session } = this.strandedSession;
        const sessionId = session.id;

        log.info({ sessionId }, 'Finalizing stranded session in the background');

        // Clear stranded state immediately so the UI can continue
        this.strandedSession = null;
        this.isRecoveryDismissed = false;

        // Run finalize workflow in the background
        this._finalizeSessionInBackground(sessionId).catch(err => {
            log.error({ err, sessionId }, 'Background finalize failed');
        });

        return { success: true };
    }

    async _finalizeSessionInBackground(sessionId: SessionId): Promise<void> {
        try {
            await this._generateAndSaveComprehensiveSummary(sessionId);
        } catch (err) {
            log.warn({ err, sessionId }, 'Failed to generate comprehensive summary for stranded session');
        }

        try {
            await liveRepositories().session.end(sessionId);
            log.info({ sessionId }, 'Finalized stranded session');
        } catch (err) {
            log.error({ err, sessionId }, 'Failed to mark stranded session as ended');
        }
    }

    // Wraps a handler so the IPC caller always gets `{ success, error }`.
    _createHandler<Args extends unknown[]>({
        run,
        successMessage,
        failureMessage,
    }: {
        run: (...args: Args) => Promise<HandlerResult | void>;
        successMessage: string | null;
        failureMessage: string;
    }): (...args: Args) => Promise<HandlerResult> {
        return async (...args: Args) => {
            try {
                const result = await run(...args);
                if (successMessage) log.info({ sessionId: this.currentSessionId }, successMessage);
                // `sendMicAudioContent` and `stopMacOSAudioCapture` return nothing on success;
                // answer `{ success: true }` for them so every handler sends the same shape.
                return result ? result : { success: true };
            } catch (e) {
                log.error({ err: e, sessionId: this.currentSessionId }, failureMessage);
                return { success: false, error: errorMessage(e) };
            }
        };
    }

    handleSendMicAudioContent = this._createHandler({
        run: (content: AudioContent) => this.sendMicAudioContent(content),
        successMessage: null,
        failureMessage: 'Error sending user audio',
    });

    handleStartMacosAudio = this._createHandler({
        run: async () => {
            if (process.platform !== 'darwin') {
                return { success: false, error: 'macOS audio capture only available on macOS' };
            }
            await this.startMacOSAudioCapture();
            return { success: true, error: null };
        },
        successMessage: 'macOS audio capture started',
        failureMessage: 'Error starting macOS audio capture',
    });

    handleStopMacosAudio = this._createHandler({
        run: () => this.stopMacOSAudioCapture(),
        successMessage: 'macOS audio capture stopped',
        failureMessage: 'Error stopping macOS audio capture',
    });
}

const listenService = new ListenService();
export default listenService;
