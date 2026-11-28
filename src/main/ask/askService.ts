import { z } from 'zod';
import type * as llmClient from '../llm/llmClient';
import type { LlmPayload } from '../llm/llmClient';
import type listenService from '../listen/listenService';
import type { Windows } from '../window/windowManager';
import type { Repositories } from '../db/createRepositories';
import { userIdOf, type Auth } from '../auth/auth';
import { errorMessage } from '../logger/errors';
import { logger } from '../logger/logger';
import type { SessionId } from '../../shared/sessionId';
import { deriveTitleFromPrompt, detectIntentFromPill, expandInsightRequest, resolveProfileForIntent } from './askRouting';
import type { ScreenshotResult } from './screenCapture';

// Built like settingsService (see the pattern note there): one object of dependencies in, the
// service's methods out. The composition root builds it once.

const log = logger.child({ module: 'AskService' });

type ListenService = typeof listenService;

export type AskServiceDependencies = {
    repositories: Pick<Repositories, 'session' | 'ask'>;
    llm: Pick<typeof llmClient, 'stream'>;
    windows: Pick<Windows, 'send' | 'broadcast' | 'isOpen' | 'isVisible' | 'setVisibility'>;
    currentUser: Auth['currentUser'];
    /** Listen's transcript so far, and its open session, which an Ask question joins. */
    listenHistory: Pick<ListenService, 'getConversationHistory' | 'getCurrentSessionData'>;
    /** The Listen preset and role, and the items its analysis has surfaced. */
    summary: Pick<ListenService['summaryService'], 'selectedPresetId' | 'selectedRoleText' | 'getCurrentContext'>;
    /** A screenshot of the screen the app is on (screenCapture.ts). */
    captureScreen: () => Promise<ScreenshotResult>;
};

export type AskService = ReturnType<typeof createAskService>;

// One chunk of the server's SSE stream (`data: {...}`). Every field is optional: the server sends
// a "searching" signal, the citations, or a content delta. A chunk that does not fit is skipped.
const StreamChunkSchema = z.object({
    status: z.string().optional(),
    query: z.unknown().optional(),
    citations: z.unknown().optional(),
    choices: z.array(z.object({ delta: z.object({ content: z.string().nullish() }).nullish() })).optional(),
});

// What `summaryService.getCurrentContext()` hands over: the terms and questions already surfaced.
const SummaryContextSchema = z.object({
    definedTerms: z.array(z.string()),
    detectedQuestions: z.array(z.string()),
});

type ScreenshotData = { base64: string; timestamp: number };

/** What the Ask window renders (sent as `ask:stateUpdate`). */
export type AskState = {
    isVisible: boolean;
    isLoading: boolean;
    isStreaming: boolean;
    currentQuestion: string;
    currentResponse: string;
    showTextInput: boolean;
    interrupted: boolean;
    screenshotData: ScreenshotData | null;
    /** Whether Cmd+Enter sends a screenshot. Set from the Ask window; kept until the app quits. */
    useScreenCapture: boolean;
    isSearching: boolean;
    searchCompleted: boolean;
    searchQuery: string | null;
    citations: unknown;
};

/**
 * The state of an empty Ask window. Startup and closing Ask both start from it; closing keeps the
 * screen capture setting, which the Ask window still shows.
 */
export const initialAskState = ({ useScreenCapture }: Pick<AskState, 'useScreenCapture'>): AskState => ({
    isVisible: false,
    isLoading: false,
    isStreaming: false,
    currentQuestion: '',
    currentResponse: '',
    showTextInput: true,
    interrupted: false,
    screenshotData: null,
    useScreenCapture,
    isSearching: false,
    searchCompleted: false,
    searchQuery: null,
    citations: [],
});

type SendResult = { success: true } | { success: false; error: string };

type Question = {
    userPrompt: string;
    useScreenCapture: boolean;
    webSearchEnabled: boolean;
    /** Typed in the Ask window: the generic `whisper` profile, and a screenshot when capture is on. */
    manual: boolean;
};

// A line that is not JSON, or not one of the chunk shapes, is skipped (as before).
function parseChunk(data: string): z.infer<typeof StreamChunkSchema> | null {
    let raw: unknown;
    try {
        raw = JSON.parse(data);
    } catch {
        return null;
    }
    const parsed = StreamChunkSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
}

function readerOf(response: Response): ReadableStreamDefaultReader<Uint8Array> {
    if (!response.body) {
        throw new Error('LLM response has no body');
    }
    return response.body.getReader();
}

function formatConversationForPrompt(conversationTexts: string[]): string {
    if (conversationTexts.length === 0) {
        return 'No conversation history available.';
    }
    return conversationTexts.join('\n'); // Send full conversation
}

export function createAskService({ repositories, llm, windows, currentUser, listenHistory, summary, captureScreen }: AskServiceDependencies) {
    let state = initialAskState({ useScreenCapture: true });
    let abortController: AbortController | null = null;

    const broadcastState = () => windows.send({ window: 'ask', channel: 'ask:stateUpdate', args: [state] });

    function broadcastQuotaUpdateFromResponse(response: Response) {
        try {
            const headers = response.headers;
            const limitHeader = headers.get('x-ratelimit-limit') || headers.get('X-RateLimit-Limit');
            const usedHeader = headers.get('x-ratelimit-used') || headers.get('X-RateLimit-Used');
            const remainingHeader = headers.get('x-ratelimit-remaining') || headers.get('X-RateLimit-Remaining');

            const limit = Number.isFinite(Number(limitHeader)) ? Number(limitHeader) : undefined;
            const used = Number.isFinite(Number(usedHeader)) ? Number(usedHeader) : undefined;
            const remaining = Number.isFinite(Number(remainingHeader)) ? Number(remainingHeader) : undefined;

            if (typeof limit === 'undefined' && typeof used === 'undefined' && typeof remaining === 'undefined') return;

            windows.broadcast({ channel: 'quota:update', args: [{ limit, used, remaining }] });
        } catch (e) {
            log.warn({ err: e }, 'Failed to broadcast quota headers');
        }
    }

    function interruptStream() {
        if (!abortController) return;
        log.info('User interrupted the stream');
        abortController.abort('User interrupted');
        abortController = null;

        // To avoid race conditions, ensure this is the definitive final state update.
        state = { ...state, isLoading: false, isStreaming: false, showTextInput: true, interrupted: true, screenshotData: null };
        broadcastState();
    }

    function setUseScreenCapture({ useScreenCapture }: Pick<AskState, 'useScreenCapture'>) {
        state.useScreenCapture = useScreenCapture;
    }

    /**
     * The Ask button and Cmd+Enter. From the shortcut, with the Ask window open on its input, it
     * asks "Assist me" about the screen; otherwise it shows or hides the window, or its input.
     */
    async function toggleAskButton({ fromShortcut = false }: { fromShortcut?: boolean } = {}) {
        const askVisible = windows.isVisible({ window: 'ask' });

        if (fromShortcut && state.showTextInput && askVisible) {
            await ask({ userPrompt: 'Assist me', useScreenCapture: state.useScreenCapture, webSearchEnabled: false, manual: false });
            return;
        }

        const hasContent = state.isLoading || state.isStreaming || state.currentResponse.length > 0;

        if (askVisible && hasContent) {
            state.showTextInput = !state.showTextInput;
            broadcastState();
            return;
        }
        if (askVisible) {
            windows.setVisibility({ window: 'ask', visible: false });
            state.isVisible = false;
        } else {
            log.info('Showing hidden Ask window');
            windows.setVisibility({ window: 'ask', visible: true });
            state.isVisible = true;
            state.showTextInput = true;
            broadcastState();
        }
    }

    async function closeAskWindow() {
        if (abortController) {
            abortController.abort('Window closed by user');
            abortController = null;
        }

        state = initialAskState({ useScreenCapture: state.useScreenCapture });
        broadcastState();

        windows.setVisibility({ window: 'ask', visible: false });

        return { success: true };
    }

    /** Closes Ask when focus leaves the app while the window shows no answer. */
    function closeIfEmpty() {
        const hasNoContent = !state.currentResponse && !state.isLoading && !state.isStreaming;
        if (hasNoContent) void closeAskWindow();
    }

    async function ask({ userPrompt: rawPrompt, useScreenCapture, webSearchEnabled, manual }: Question): Promise<SendResult> {
        const userPrompt = rawPrompt.trim();
        const conversationHistoryRaw = listenHistory.getConversationHistory();

        // Detect if this is a suggested search from summary
        const isSuggestedSearch = userPrompt.startsWith('🌐 Search:');
        let actualPrompt = userPrompt;
        const searchForce = webSearchEnabled || isSuggestedSearch;

        if (isSuggestedSearch) {
            // Parse: 🌐 Search: [Label] | [Query]
            const [label = '', query] = userPrompt.replace('🌐 Search:', '').trim().split('|');
            actualPrompt = (query ?? label).trim();
        }

        const originalPrompt = actualPrompt; // Keep for title derivation
        if (!actualPrompt) {
            actualPrompt = 'Help me';
        }

        windows.setVisibility({ window: 'ask', visible: true });
        state = {
            ...state,
            isLoading: true,
            isStreaming: false,
            isSearching: false, // Don't assume search until status signal is received
            searchCompleted: false,
            searchQuery: null,
            citations: [],
            currentQuestion: actualPrompt,
            currentResponse: '',
            showTextInput: false,
            interrupted: false,
            screenshotData: null, // Reset screenshot data, will be set after capture
        };
        broadcastState();

        if (abortController) {
            abortController.abort('New request received.');
        }
        const controller = new AbortController();
        abortController = controller;
        const { signal } = controller;

        let sessionId: SessionId | null = null;

        try {
            log.info({ promptPreview: actualPrompt.substring(0, 50), historyItems: conversationHistoryRaw.length }, 'Processing message');

            // In a meeting (an open Listen session), the question joins the Listen session.
            const isInMeeting = Boolean(listenHistory.getCurrentSessionData().sessionId);
            const userId = userIdOf(currentUser());

            if (isInMeeting) {
                sessionId = repositories.session.getOrCreateActive({ userId, requestedType: 'listen' });
                log.info({ sessionId }, 'Using meeting session for ask question');
            } else {
                // Standalone question - create new session for each question
                sessionId = repositories.session.create({ userId, type: 'ask' });
                log.info({ sessionId }, 'Created new question session');
                const derived = deriveTitleFromPrompt({ prompt: originalPrompt });
                if (derived && sessionId) {
                    try {
                        repositories.session.updateTitle({ id: sessionId, title: derived });
                        log.info({ sessionId, title: derived }, 'Titled question session');
                    } catch (e) {
                        log.warn({ err: e, sessionId }, 'Failed to update session title for ask session');
                    }
                }
            }
            repositories.ask.addAiMessage({ sessionId, role: 'user', content: actualPrompt.trim() });
            log.info({ sessionId }, 'Saved user prompt');

            // A screenshot goes with a question typed in the Ask window, and with 'Assist me' (the
            // Ask template's empty-input fallback), when screen capture is on.
            const isAssistMe = actualPrompt.trim().toLowerCase() === 'assist me';
            const shouldCaptureScreenshot = useScreenCapture && (manual || isAssistMe);
            let screenshotBase64: string | null = null;
            if (shouldCaptureScreenshot) {
                const screenshotResult = await captureScreen();
                screenshotBase64 = screenshotResult.success ? screenshotResult.base64 : null;
            }
            const screenshotTaken = Boolean(screenshotBase64);

            state.screenshotData = screenshotBase64 ? { base64: screenshotBase64, timestamp: Date.now() } : null;
            broadcastState();

            const conversationHistory = formatConversationForPrompt(conversationHistoryRaw);
            log.info(
                { clickLen: actualPrompt.trim().length, historyChars: conversationHistory.length, screenshot: screenshotBase64 ? 1 : 0 },
                'What the LLM sees'
            );
            const expansion = expandInsightRequest({ prompt: actualPrompt });
            log.info({ mode: expansion.mode }, 'Expanded intent (heuristic)');

            // Prefer explicit click intent detection from pill labels/prefixes
            const explicitIntent = detectIntentFromPill({ prompt: userPrompt }) || expansion.mode;
            const activePreset = summary.selectedPresetId || null;

            log.info({ intent: explicitIntent, preset: activePreset }, 'Routing');

            const resolved = resolveProfileForIntent({ intent: explicitIntent, presetId: activePreset });
            const { useConversationContext, shouldIncludeRole } = resolved;
            let profileToUse = resolved.profileToUse;

            if (manual) {
                log.info('Manual Ask detected, forcing default profile: whisper');
                profileToUse = 'whisper';
                // Keep context decision based on intent (e.g., define=false), do not override
            }

            // The role context of the Listen preset (default + user custom context)
            const roleContext = summary.selectedRoleText || '';
            log.info({ chars: roleContext.length }, 'Role context length');

            const contextForPrompt = useConversationContext ? conversationHistory : '';

            const userContent = screenshotBase64
                ? [
                      { type: 'text', text: actualPrompt.trim() },
                      { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${screenshotBase64}` } },
                  ]
                : actualPrompt.trim();

            if (screenshotBase64) {
                log.info({ b64Len: screenshotBase64.length, head: screenshotBase64.slice(0, 32) }, 'Screenshot present');
            }

            // The server expects { transcript, previousItems } for both analysis and action profiles
            let context: { transcript: string; previousItems: string[] } | null = null;
            if (useConversationContext && contextForPrompt) {
                const parsedContext = SummaryContextSchema.safeParse(summary.getCurrentContext());
                const summaryContext = parsedContext.success ? parsedContext.data : null;

                context = {
                    transcript: contextForPrompt,
                    previousItems: summaryContext
                        ? [
                              ...summaryContext.definedTerms.map(term => `📘 Define ${term}`),
                              ...summaryContext.detectedQuestions.map(question => `❓ ${question}`),
                          ]
                        : [],
                };
                log.info({ transcriptChars: contextForPrompt.length, previousItems: context.previousItems.length }, 'Context built');
            }

            const includeRole = shouldIncludeRole && roleContext && profileToUse !== 'whisper';
            const payload: LlmPayload = { profile: profileToUse, userContent, context };

            if (searchForce) {
                payload.forceSearch = true;
                log.info('Web search enabled for this request (forceSearch=true)');
            }

            // Add role unless excluded for this intent type OR profile is whisper (generic chatbot)
            if (includeRole) {
                payload.role = roleContext;
                log.info({ intent: explicitIntent }, 'Including role context');
            } else if (!shouldIncludeRole) {
                log.info({ intent: explicitIntent }, 'Excluding role context (objective/factual)');
            } else if (profileToUse === 'whisper') {
                log.info('Excluding role context for whisper profile (generic chatbot)');
            }

            log.info(
                { profile: profileToUse, hasImage: Boolean(screenshotBase64), hasContext: !!context, hasRole: !!payload.role },
                'Sending request to LLM'
            );

            try {
                const streamed = await streamAnswer({ payload, sessionId, signal });
                if (streamed.kind === 'noWindow') return { success: false, error: streamed.error };
                log.info({ screenshotTaken }, 'LLM stream finished');
                return { success: true };
            } catch (multimodalError) {
                // Another kind of error, or there was no screenshot: throw it as it is.
                if (!screenshotBase64) throw multimodalError;

                // The server did not take the image: retry with text only. (`_isMultimodalError`
                // was an async method whose Promise was always truthy, so any failure with a
                // screenshot retried. The retry rule is kept as it ran.)
                log.info({ reason: errorMessage(multimodalError) }, 'Multimodal request failed, retrying with text-only');

                const textOnlyPayload: LlmPayload = { profile: profileToUse, userContent: `User Request: ${userPrompt.trim()}`, context };
                if (includeRole) {
                    textOnlyPayload.role = roleContext;
                }
                const streamed = await streamAnswer({ payload: textOnlyPayload, sessionId, signal });
                if (streamed.kind === 'noWindow') return { success: false, error: streamed.error };
                log.info({ screenshotTaken }, 'LLM stream finished (fallback)');
                return { success: true };
            }
        } catch (error) {
            log.error({ err: error, sessionId }, 'Error during message processing');
            state = { ...state, isLoading: false, isStreaming: false, showTextInput: true };
            broadcastState();

            const message = errorMessage(error);
            // Detect quota exceeded via status text to keep logic simple
            const msg = message.toLowerCase();
            if (msg.includes('429') || msg.includes('too many requests')) {
                windows.send({ window: 'ask', channel: 'ask-response-stream-error', args: [{ error: 'quota_exceeded' }] });
            } else {
                windows.send({ window: 'ask', channel: 'ask-response-stream-error', args: [{ error: message || 'Unknown error occurred' }] });
            }

            return { success: false, error: message };
        }
    }

    // Sends the payload and streams the answer into the Ask window. Throws when the request fails
    // or the answer has no body (the caller may retry). With no Ask window to stream into, the
    // answer is dropped, and the question fails without an error event.
    async function streamAnswer({
        payload,
        sessionId,
        signal,
    }: {
        payload: LlmPayload;
        sessionId: SessionId | null;
        signal: AbortSignal;
    }): Promise<{ kind: 'streamed' } | { kind: 'noWindow'; error: string }> {
        const response = await llm.stream({ payload, signal });

        // Broadcast quota headers immediately on stream start
        broadcastQuotaUpdateFromResponse(response);
        log.info('LLM responded, starting to process stream');

        if (!windows.isOpen({ window: 'ask' })) {
            log.error('Ask window is not available to send stream to');
            void response.body?.getReader().cancel();
            return { kind: 'noWindow', error: 'Ask window is not available.' };
        }

        const reader = readerOf(response);
        signal.addEventListener('abort', () => {
            log.info({ reason: signal.reason }, 'Aborting stream reader');
            reader.cancel(signal.reason).catch(() => {
                /* Ignore errors when already cancelled */
            });
        });

        await processStream({ reader, sessionId, signal });
        return { kind: 'streamed' };
    }

    async function processStream({
        reader,
        sessionId,
        signal,
    }: {
        reader: ReadableStreamDefaultReader<Uint8Array>;
        sessionId: SessionId | null;
        signal: AbortSignal;
    }): Promise<void> {
        const decoder = new TextDecoder();
        let fullResponse = '';
        let tokenCount = 0;

        try {
            state.isLoading = false;
            state.isStreaming = true;
            broadcastState();

            log.info('Starting to process LLM response stream');

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const lines = decoder
                    .decode(value)
                    .split('\n')
                    .filter(line => line.trim() !== '');

                for (const line of lines) {
                    if (!line.startsWith('data: ')) continue;
                    const data = line.substring(6);
                    if (data === '[DONE]') {
                        log.info('LLM stream completed with [DONE] signal');
                        return;
                    }
                    const json = parseChunk(data);
                    if (!json) continue;

                    // Handle immediate feedback signal (status: searching)
                    if (json.status === 'searching') {
                        state.isSearching = true;
                        state.searchCompleted = false;
                        // Update query ONLY if server provides it explicitly AND it's a string
                        if (json.query && typeof json.query === 'string') {
                            state.searchQuery = json.query.trim();
                        } else if (json.query) {
                            log.warn({ type: typeof json.query, value: json.query }, 'Unexpected query format received');
                        }
                        broadcastState();
                        continue;
                    }

                    if (json.citations) {
                        state.citations = json.citations;
                        state.isSearching = false;
                        state.searchCompleted = true;
                        broadcastState();
                        continue;
                    }

                    const token = json.choices?.[0]?.delta?.content || '';
                    if (token) {
                        if (state.isSearching) {
                            // Searching was active, but now we have real result tokens
                            state.isSearching = false;
                            state.searchCompleted = true;
                        }

                        tokenCount++;
                        fullResponse += token;
                        state.currentResponse = fullResponse;
                        broadcastState();
                    }
                }
            }

            log.info({ tokenCount, responseChars: fullResponse.length }, 'Stream processing completed');
        } catch (streamError) {
            if (signal.aborted) {
                log.info({ reason: signal.reason }, 'Stream reading was intentionally cancelled');
            } else {
                log.error({ err: streamError, sessionId }, 'Error while processing stream');
                windows.send({ window: 'ask', channel: 'ask-response-stream-error', args: [{ error: errorMessage(streamError) }] });
            }
        } finally {
            state.isStreaming = false;
            // If the stream was aborted, `interruptStream` is responsible for state.
            if (!signal.aborted) {
                state.currentResponse = fullResponse;
                broadcastState();
            }

            if (fullResponse) {
                try {
                    repositories.ask.addAiMessage({ sessionId, role: 'assistant', content: fullResponse });
                    log.info({ sessionId }, 'Saved partial or full assistant response after stream ended');
                } catch (dbError) {
                    log.error({ err: dbError, sessionId }, 'Failed to save assistant response after stream ended');
                }
            }
        }
    }

    return {
        /** The state the Ask window shows. */
        getState: (): Readonly<AskState> => state,
        setUseScreenCapture,
        toggleAskButton,
        closeAskWindow,
        closeIfEmpty,
        interruptStream,

        /** A question typed in the Ask window: the generic profile, with the window's settings. */
        sendMessageManual: ({ userPrompt, useScreenCapture, webSearchEnabled }: { userPrompt: string; useScreenCapture: boolean; webSearchEnabled: boolean }) =>
            ask({ userPrompt, useScreenCapture, webSearchEnabled, manual: true }),

        /** A question clicked in Listen's summary: routed by its pill and the Listen preset. */
        sendMessage: ({ userPrompt }: { userPrompt: string }) =>
            ask({ userPrompt, useScreenCapture: true, webSearchEnabled: false, manual: false }),
    };
}
