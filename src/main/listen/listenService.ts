import { z } from 'zod';
import type { AudioContent, Speaker, SttService } from './stt/sttService';
import type { AnalysisContext, SummaryService } from './summary/summaryService';
import { userIdOf, type Auth } from '../auth/auth';
import type { Repositories } from '../db/createRepositories';
import type { SessionRow } from '../db/repositories/session';
import type { TranscriptRow } from './stt/sttRepository';
import type { Insight } from './summary/insightsRepository';
import type { LlmClient } from '../llm/llmClient';
import type { SettingsService } from '../settings/settingsService';
import type { Windows } from '../window/windowManager';
import { logger } from '../logger/logger';
import type { SessionId } from '../../shared/sessionId';
import { ListenButtonTextSchema, type EventArgs, type EventChannel, type Outcome, type RecoveryAction } from '../../shared/ipc';
import { errorMessage } from '../logger/errors';

// Built like settingsService (see the pattern note in ticket 05): one object of dependencies in, the
// service's methods out. The composition root builds it once, after the STT and summary services.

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

export type ListenServiceDependencies = {
    sttService: SttService;
    summaryService: SummaryService;
    repositories: {
        session: Pick<Repositories['session'], 'findLatestUnfinishedListen' | 'getOrCreateActive' | 'touch' | 'end' | 'updateTitle'>;
        stt: Pick<Repositories['stt'], 'getAllTranscriptsBySessionId' | 'addTranscript'>;
        summary: Pick<Repositories['summary'], 'getAllInsightsBySessionId' | 'saveSummary'>;
    };
    /** The saved analysis preset, applied when a session starts. */
    settings: Pick<SettingsService, 'getSettings'>;
    /** WhisperAPP's LLM route, for the meeting summary when a session ends. */
    llm: Pick<LlmClient, 'chat'>;
    windows: Pick<Windows, 'send' | 'setVisibility' | 'isOpen'>;
    currentUser: Auth['currentUser'];
};

export type ListenService = ReturnType<typeof createListenService>;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function createListenService({ sttService, summaryService, repositories, settings, llm, windows, currentUser }: ListenServiceDependencies) {
    let currentSessionId: SessionId | null = null;
    let isInitializingSession = false;
    let strandedSession: StrandedSession | null = null;
    let isRecoveryDismissed = false;

    const sendToListen = <C extends EventChannel>({ channel, args }: { channel: C; args: EventArgs[C] }): void => {
        windows.send({ window: 'listen', channel, args });
    };

    async function findStrandedSession(): Promise<StrandedSession | null> {
        try {
            const uid = userIdOf(currentUser());
            if (!uid) {
                log.info('Recovery: no user, skipping check');
                return null;
            }

            const session = repositories.session.findLatestUnfinishedListen({ userId: uid });
            if (!session) {
                log.info({ uid }, 'Recovery: no unfinished sessions');
                return null;
            }

            const transcripts = repositories.stt.getAllTranscriptsBySessionId(session.id);
            if (transcripts.length === 0) {
                log.info({ uid, sessionId: session.id }, 'Recovery: session found but no transcripts');
                return null;
            }

            const insights = repositories.summary.getAllInsightsBySessionId(session.id);

            log.info({ uid, sessionId: session.id, transcripts: transcripts.length, insightRounds: insights.length }, 'Recovery: found stranded session');
            return { session, transcripts, insights };
        } catch (err) {
            log.error({ err }, 'Recovery: failed to look for a stranded session');
            return null;
        }
    }

    function notifyHeaderOfStrandedSession(session: SessionRow): void {
        windows.send({
            window: 'header',
            channel: 'listen:stranded-session-detected',
            args: [{ id: session.id, title: session.title || 'Untitled Session', started_at: session.started_at }],
        });
    }

    async function handleTranscriptionComplete({ speaker, text }: { speaker: Speaker; text: string }): Promise<void> {
        const trimmedText = text.trim();
        const sessionId = currentSessionId;
        if (trimmedText.length < 3) {
            log.info({ sessionId, speaker, chars: trimmedText.length }, 'Skipping very short transcription');
            return; // Pre-filter short noise before DB or analysis
        }

        log.info({ sessionId, speaker, chars: trimmedText.length }, 'Forwarding meaningful utterance');
        saveConversationTurn({ speaker, transcription: trimmedText });
        void summaryService.addConversationTurn({ speaker, text: trimmedText });
    }

    async function handleSttQuotaExceeded(resetAt: string): Promise<void> {
        log.info({ sessionId: currentSessionId, resetAt }, 'STT quota exceeded');

        sendToListen({ channel: 'change-listen-capture-state', args: [{ status: 'stop' }] });

        // Close the relay, but keep the database session open.
        try {
            await sttService.closeSessions();
            sttService.stopMacOSAudioCapture();
        } catch (err) {
            log.error({ err, sessionId: currentSessionId }, 'Failed to stop audio on quota exceeded');
        }

        windows.send({ window: 'header', channel: 'stt:quotaExceeded', args: [{ resetAt }] });
        windows.send({
            window: 'header',
            channel: 'listen:changeSessionResult',
            args: [{ success: false, nextStatus: 'beforeSession', error: 'STT_AUDIO_QUOTA_EXCEEDED' }],
        });

        // The Listen window's SttView shows the quota message.
        windows.send({ window: 'listen', channel: 'stt:quotaExceeded', args: [{ resetAt }] });
        windows.send({ window: 'listen', channel: 'session-state-changed', args: [{ isActive: false, mode: 'quotaExceeded' }] });
    }

    function saveConversationTurn({ speaker, transcription }: { speaker: Speaker; transcription: string }): void {
        if (!currentSessionId) {
            log.error({ speaker }, 'Cannot save turn: no active session id');
            return;
        }
        if (transcription.trim() === '') return;

        try {
            repositories.session.touch(currentSessionId);
            repositories.stt.addTranscript({ sessionId: currentSessionId, speaker, text: transcription.trim() });
            log.info({ sessionId: currentSessionId, speaker }, 'Saved transcript');
        } catch (error) {
            log.error({ err: error, sessionId: currentSessionId }, 'Failed to save transcript');
        }
    }

    async function initializeNewSession(): Promise<boolean> {
        try {
            currentSessionId = repositories.session.getOrCreateActive({ userId: userIdOf(currentUser()), requestedType: 'listen' });
            log.info({ sessionId: currentSessionId }, 'Listen session ensured');

            summaryService.setSessionId({ sessionId: currentSessionId });
            summaryService.resetConversationHistory();

            // Apply the saved analysis preset.
            try {
                const currentSettings = await settings.getSettings();
                await summaryService.setAnalysisPreset({ presetId: currentSettings.analysisPresetId || 'meetings' });
            } catch (e) {
                log.warn({ err: e, sessionId: currentSessionId }, 'Failed to apply saved analysis preset');
            }

            log.info({ sessionId: currentSessionId }, 'New conversation session started');
            return true;
        } catch (error) {
            log.error({ err: error }, 'Failed to initialize new session in DB');
            currentSessionId = null;
            return false;
        }
    }

    // Connects the relay, trying again a few times; throws when every attempt failed.
    async function connectSttWithRetry({ language, failure }: { language: string; failure: string }): Promise<void> {
        for (let attempt = 1; attempt <= STT_MAX_RETRY; attempt++) {
            try {
                await sttService.initializeSttSessions({ language });
                return;
            } catch (err) {
                log.warn({ err, attempt, sessionId: currentSessionId }, 'STT connection attempt failed');
                if (attempt < STT_MAX_RETRY) {
                    await sleep(STT_RETRY_DELAY_MS);
                }
            }
        }
        throw new Error(failure);
    }

    async function initializeSession(language = 'en'): Promise<boolean> {
        if (isInitializingSession) {
            log.info('Session initialization already in progress');
            return false;
        }

        isInitializingSession = true;
        try {
            const sessionInitialized = await initializeNewSession();
            if (!sessionInitialized) {
                throw new Error('Failed to initialize database session');
            }

            await connectSttWithRetry({ language, failure: 'STT init failed after retries' });
            log.info({ sessionId: currentSessionId }, 'Listen service initialized');

            sendToListen({ channel: 'change-listen-capture-state', args: [{ status: 'start' }] });
            return true;
        } catch (error) {
            log.error({ err: error, sessionId: currentSessionId }, 'Failed to initialize listen service');
            return false;
        } finally {
            isInitializingSession = false;
        }
    }

    async function closeSession(): Promise<void> {
        sendToListen({ channel: 'change-listen-capture-state', args: [{ status: 'stop' }] });
        await sttService.closeSessions();
        sttService.stopMacOSAudioCapture();

        if (currentSessionId) {
            const endedSessionId = currentSessionId;
            repositories.session.end(endedSessionId);
            log.info({ sessionId: endedSessionId }, 'Session ended');

            // In the background: the meeting summary from the full transcript (title, summary,
            // key topics, action items).
            void generateAndSaveComprehensiveSummary(endedSessionId);
        }

        currentSessionId = null;
        log.info('Listen service session closed');
    }

    function pauseSession(): void {
        sendToListen({ channel: 'change-listen-capture-state', args: [{ status: 'stop' }] });
        try {
            // The relay stays open on pause, for a fast resume.
            sttService.stopMacOSAudioCapture();
        } catch (error) {
            log.error({ err: error, sessionId: currentSessionId }, 'Failed to pause listen session');
            return;
        }
        // The database session stays open too, so Ask can join it.
        log.info({ sessionId: currentSessionId }, 'Session paused (not ended)');
    }

    function resumeSession(): void {
        // Local capture restarts; the relay stayed open during the pause.
        sendToListen({ channel: 'change-listen-capture-state', args: [{ status: 'start' }] });
    }

    async function generateAndSaveComprehensiveSummary(sessionId: SessionId): Promise<void> {
        try {
            log.info({ sessionId }, 'Looking for transcripts for comprehensive summary');
            const allTranscripts = repositories.stt.getAllTranscriptsBySessionId(sessionId);
            log.info({ sessionId, transcripts: allTranscripts.length }, 'Found transcripts for comprehensive summary');

            if (allTranscripts.length === 0) {
                log.info({ sessionId }, 'No transcripts found for comprehensive summary');
                return;
            }

            const fullTranscript = allTranscripts.map(t => `${t.speaker || 'Unknown'}: ${t.text || ''}`.trim()).join('\n');
            if (!fullTranscript.trim()) {
                log.info({ sessionId }, 'Empty transcript for comprehensive summary');
                return;
            }

            log.info({ sessionId }, 'Generating comprehensive summary');
            // An empty `userContent`: WhisperAPP builds the prompt from the transcript.
            const completion = await llm.chat({ profile: 'comprehensive_summary', userContent: '', context: { transcript: fullTranscript } });
            const responseText = completion.content.trim();

            let summaryData: ComprehensiveSummary;
            try {
                // The JSON may come inside a markdown code block.
                const jsonString = responseText.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/i)?.[1] ?? responseText;
                summaryData = ComprehensiveSummarySchema.parse(JSON.parse(jsonString));
            } catch (parseError) {
                log.warn({ err: parseError, sessionId }, 'Failed to parse comprehensive summary JSON');
                summaryData = {
                    title: `Meeting Summary - ${new Date().toLocaleDateString()}`,
                    summary: `Meeting transcript analysis completed. ${allTranscripts.length} conversation turns recorded.`,
                    key_topics: ['Meeting recorded'],
                    action_items: [],
                };
            }

            repositories.summary.saveSummary({
                sessionId,
                tldr: summaryData.summary,
                text: responseText, // the full LLM answer
                bullet_json: JSON.stringify(summaryData.key_topics || []),
                action_json: JSON.stringify(summaryData.action_items || []),
                model: 'comprehensive_summary',
            });
            log.info({ sessionId, profile: 'comprehensive_summary' }, 'Comprehensive summary saved');

            if (summaryData.title && summaryData.title !== 'Meeting Summary') {
                try {
                    repositories.session.updateTitle({ id: sessionId, title: summaryData.title });
                    log.info({ sessionId, title: summaryData.title, profile: 'comprehensive_summary' }, 'Session title updated');
                } catch (titleError) {
                    log.warn({ err: titleError, sessionId }, 'Could not update session title');
                }
            }
        } catch (err) {
            log.warn({ err, sessionId }, 'Failed to generate and save comprehensive summary');
        }
    }

    async function resumeStrandedSession(stranded: StrandedSession): Promise<{ success: true }> {
        const { session, transcripts, insights } = stranded;

        // The stranded session becomes the current one; no new session is made.
        currentSessionId = session.id;
        summaryService.setSessionId({ sessionId: session.id });

        // The transcript comes back without a new analysis.
        summaryService.hydrateConversation({ transcripts });

        const latestInsight = insights.at(-1);
        if (latestInsight) {
            log.info(
                { sessionId: session.id, summaryPoints: latestInsight.payload.summary.length, actions: latestInsight.payload.actions.length },
                'Recovery: hydrating insights'
            );
            summaryService.hydrateInsights({ payload: latestInsight.payload });
        } else {
            log.info({ sessionId: session.id }, 'Recovery: no insights to hydrate');
        }

        if (transcripts.length > 0 && windows.isOpen({ window: 'listen' })) {
            log.info({ sessionId: session.id, transcripts: transcripts.length }, 'Recovery: sending transcripts to UI');
            transcripts.forEach(t => {
                sendToListen({ channel: 'stt-update', args: [{ speaker: t.speaker, text: t.text, isFinal: true, isPartial: false }] });
            });
            // The Listen window cuts off the restored lines until its height is measured again.
            setTimeout(() => sendToListen({ channel: 'force-height-recalc', args: [] }), 200);
        }

        // SummaryView leaves its "Insights will appear here" placeholder once it has the transcript.
        if (transcripts.length > 0) {
            const history = transcripts.map(t => ({ speaker: t.speaker, text: t.text }));
            sendToListen({ channel: 'listen:sync-conversation-history', args: [history] });
        }

        log.info({ sessionId: session.id, transcripts: transcripts.length, insightRounds: insights.length }, 'Resumed stranded session');

        strandedSession = null;
        isRecoveryDismissed = false;

        await connectSttWithRetry({ language: 'en', failure: 'STT resume failed after retries' });

        const hasListenWindow = windows.isOpen({ window: 'listen' });
        if (insights.length > 0 && hasListenWindow) {
            log.info({ sessionId: session.id, insightRounds: insights.length }, 'Recovery: sending insight rounds to UI');
            // Newest first, as in a live session.
            [...insights].reverse().forEach(insight => {
                sendToListen({ channel: 'summary-update', args: [{ ...insight.payload, presetId: summaryService.getCurrentContext().selectedPresetId }] });
            });
        } else {
            log.info({ sessionId: session.id, insightRounds: insights.length, hasWindow: hasListenWindow }, 'Recovery: not sending insights');
        }

        sendToListen({ channel: 'change-listen-capture-state', args: [{ status: 'start' }] });
        sendToListen({ channel: 'session-state-changed', args: [{ isActive: true, mode: 'resume' }] });
        windows.setVisibility({ window: 'listen', visible: true });
        windows.send({ window: 'header', channel: 'listen:changeSessionResult', args: [{ success: true, nextStatus: 'inSession' }] });

        return { success: true };
    }

    function finalizeStrandedSession(stranded: StrandedSession): HandlerResult {
        const sessionId = stranded.session.id;
        log.info({ sessionId }, 'Finalizing stranded session in the background');

        // Cleared at once, so the UI can go on.
        strandedSession = null;
        isRecoveryDismissed = false;

        void (async () => {
            await generateAndSaveComprehensiveSummary(sessionId);
            try {
                repositories.session.end(sessionId);
                log.info({ sessionId }, 'Finalized stranded session');
            } catch (err) {
                log.error({ err, sessionId }, 'Failed to mark stranded session as ended');
            }
        })();

        return { success: true };
    }

    // Wraps a handler so the IPC caller always gets `{ success, error }`.
    function outcomeOf<Args extends unknown[]>({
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
                if (successMessage) log.info({ sessionId: currentSessionId }, successMessage);
                // Sending mic audio and stopping capture return nothing on success; answer
                // `{ success: true }` for them so every handler sends the same shape.
                return result ? result : { success: true };
            } catch (e) {
                log.error({ err: e, sessionId: currentSessionId }, failureMessage);
                return { success: false, error: errorMessage(e) };
            }
        };
    }

    sttService.setCallbacks({
        onTranscriptionComplete: ({ speaker, text }) => {
            void handleTranscriptionComplete({ speaker, text });
        },
        onQuotaExceeded: resetAt => {
            void handleSttQuotaExceeded(resetAt);
        },
    });
    log.info('Service created');

    return {
        /** At startup: finds a listen session a crash left open, and tells the header. */
        async bootstrapRecovery(): Promise<void> {
            log.info('Recovery: bootstrap starting');
            strandedSession = await findStrandedSession();
            if (strandedSession && !isRecoveryDismissed) {
                log.info({ sessionId: strandedSession.session.id }, 'Recovery: notifying header');
                notifyHeaderOfStrandedSession(strandedSession.session);
            }
        },

        getStrandedSessionInfo(): StrandedSessionInfo | null {
            if (!strandedSession) return null;
            const { id, title, started_at } = strandedSession.session;
            return { id, title: title || 'Untitled Session', started_at };
        },

        // `dismiss` is main's own: the toast sends only `resume` and `finalize`.
        async handleRecoveryAction({ action, sessionId }: { action: RecoveryAction | 'dismiss'; sessionId: string }): Promise<HandlerResult> {
            const stranded = strandedSession;
            if (!stranded || stranded.session.id !== sessionId) {
                log.warn({ expectedSessionId: stranded?.session.id, sessionId, action }, 'Recovery action session mismatch');
                return { success: false, error: 'Session mismatch' };
            }

            try {
                switch (action) {
                    case 'resume':
                        return await resumeStrandedSession(stranded);
                    case 'finalize':
                        return finalizeStrandedSession(stranded);
                    case 'dismiss':
                        isRecoveryDismissed = true;
                        strandedSession = null;
                        return { success: true };
                }
            } catch (err) {
                log.error({ err, sessionId, action }, 'Recovery action failed');
                return { success: false, error: errorMessage(err) };
            }
        },

        // The IPC schema already limits the text to the header's buttons; this parses it again so
        // main's own callers get the same check.
        async handleListenRequest(listenButtonText: string): Promise<void> {
            const sendResultToHeader = (result: EventArgs['listen:changeSessionResult'][0]) => {
                windows.send({ window: 'header', channel: 'listen:changeSessionResult', args: [result] });
            };
            const sendSessionState = (state: EventArgs['session-state-changed'][0]) => {
                windows.send({ window: 'listen', channel: 'session-state-changed', args: [state] });
            };

            try {
                const button = ListenButtonTextSchema.safeParse(listenButtonText);
                if (!button.success) throw new Error(`[ListenService] unknown listenButtonText: ${listenButtonText}`);
                switch (button.data) {
                    case 'Listen': {
                        log.info({ sessionId: currentSessionId }, 'changeSession to "Listen"');

                        // A stranded session the user has not dismissed must be resolved first.
                        if (strandedSession && !isRecoveryDismissed) {
                            log.info({ strandedSessionId: strandedSession.session.id }, 'Blocking Listen: stranded session must be resolved');
                            notifyHeaderOfStrandedSession(strandedSession.session);
                            sendResultToHeader({ success: false, nextStatus: 'beforeSession' });
                            return;
                        }

                        if (sttService.isSessionActive()) {
                            windows.setVisibility({ window: 'listen', visible: true });
                            setTimeout(() => {
                                try {
                                    sendToListen({ channel: 'listen:sync-conversation-history', args: [summaryService.getConversationHistory()] });
                                } catch (e) {
                                    log.warn({ err: e, sessionId: currentSessionId }, 'Failed to sync conversation history');
                                }
                            }, 100);
                            sendSessionState({ isActive: true, mode: 'start' });
                        } else if (await initializeSession()) {
                            windows.setVisibility({ window: 'listen', visible: true });
                            sendSessionState({ isActive: true, mode: 'start' });
                        } else {
                            // The header stays before the session.
                            sendResultToHeader({ success: false, nextStatus: 'beforeSession' });
                            return;
                        }
                        sendResultToHeader({ success: true, nextStatus: 'inSession' });
                        return;
                    }

                    case 'Stop':
                        log.info({ sessionId: currentSessionId }, 'changeSession to "Stop"');
                        pauseSession();
                        sendSessionState({ isActive: false, mode: 'pause' });
                        sendResultToHeader({ success: true, nextStatus: 'paused' });
                        return;

                    case 'Resume':
                        log.info({ sessionId: currentSessionId }, 'changeSession to "Resume"');
                        resumeSession();
                        sendSessionState({ isActive: true, mode: 'resume' });
                        sendResultToHeader({ success: true, nextStatus: 'inSession' });
                        return;

                    case 'Done':
                        log.info({ sessionId: currentSessionId }, 'changeSession to "Done"');
                        try {
                            await closeSession();
                        } catch (error) {
                            log.error({ err: error, sessionId: currentSessionId }, 'Failed to close listen session');
                        }
                        windows.setVisibility({ window: 'listen', visible: false });
                        sendSessionState({ isActive: false, mode: 'end' });
                        summaryService.resetConversationHistory();
                        sendResultToHeader({ success: true, nextStatus: 'beforeSession' });
                        return;
                }
            } catch (error) {
                log.error({ err: error, sessionId: currentSessionId, listenButtonText }, 'Listen request failed');
                sendResultToHeader({ success: false });
                throw error;
            }
        },

        handleSendMicAudioContent: outcomeOf({
            run: (content: AudioContent) => sttService.sendMicAudioContent(content),
            successMessage: null,
            failureMessage: 'Error sending user audio',
        }),

        /** Sends system audio to the relay, and back to the Listen window. Rejects when no session is open. */
        async handleSendSystemAudioContent({ data, mimeType }: AudioContent): Promise<{ success: true }> {
            const result = await sttService.sendSystemAudioContent({ data, mimeType });
            sendToListen({ channel: 'system-audio-data', args: [{ data }] });
            return result;
        },

        handleStartMacosAudio: outcomeOf({
            run: async () => {
                if (process.platform !== 'darwin') {
                    return { success: false, error: 'macOS audio capture only available on macOS' };
                }
                await sttService.startMacOSAudioCapture();
                return { success: true, error: null };
            },
            successMessage: 'macOS audio capture started',
            failureMessage: 'Error starting macOS audio capture',
        }),

        handleStopMacosAudio: outcomeOf({
            run: async () => sttService.stopMacOSAudioCapture(),
            successMessage: 'macOS audio capture stopped',
            failureMessage: 'Error stopping macOS audio capture',
        }),

        isSessionActive(): boolean {
            return sttService.isSessionActive();
        },

        /** Applies an analysis preset to the running analysis. */
        setAnalysisPreset({ presetId }: { presetId: string | null }) {
            return summaryService.setAnalysisPreset({ presetId });
        },

        /** At quit and after a crash: stops the audio, and keeps the session open for recovery. */
        async stopAudioCapture(): Promise<void> {
            try {
                sendToListen({ channel: 'change-listen-capture-state', args: [{ status: 'stop' }] });
                await sttService.closeSessions();
                sttService.stopMacOSAudioCapture();
            } catch (err) {
                log.error({ err, sessionId: currentSessionId }, 'Failed to stop audio capture');
            }
        },

        getCurrentSessionData() {
            return {
                sessionId: currentSessionId,
                conversationHistory: summaryService.getConversationHistory(),
                totalTexts: summaryService.getConversationHistory().length,
                analysisData: summaryService.getCurrentAnalysisData(),
            };
        },

        getConversationHistory(): string[] {
            return summaryService.getConversationHistory();
        },

        /** What Ask reads from the running analysis: the profile and preset in use, and its role text. */
        getAnalysisContext(): AnalysisContext {
            return summaryService.getCurrentContext();
        },
    };
}
