import { z } from 'zod';
import type * as llmClient from '../../llm/llmClient';
import type { Repositories } from '../../db/createRepositories';
import type { Settings } from '../../config/config';
import type { SettingsService } from '../../settings/settingsService';
import type { Windows } from '../../window/windowManager';
import type { InsightPayload } from './insightsRepository';
import { logger } from '../../logger/logger';
import { errorMessage } from '../../logger/errors';
import type { SessionId } from '../../../shared/sessionId';

const log = logger.child({ module: 'SummaryService' });

// Recent turns sent with each analysis request.
const MAX_TURNS = 30;
const RECAP_ACTION = '🗒️ Recap meeting so far';
const DEFAULT_FOLLOW_UPS = ['✉️ Draft a follow-up email', '✅ Generate action items', '📝 Show summary'];

// The result of one analysis round, as the Listen window shows it. A round restored from the
// database (`hydrateInsights`) also carries `sections`; a parsed LLM answer carries `rawLLMOutput`.
export type AnalysisResult = {
    summary: string[];
    actions: string[];
    followUps: string[];
    rawLLMOutput?: unknown;
    sections?: unknown[];
};

type AnalysisRound = { timestamp: number; data: AnalysisResult; conversationLength: number };

// `analysisHistory` holds the rounds of this run and the round restored after a crash.
type AnalysisHistoryEntry = AnalysisRound | InsightPayload;

/** What Listen's analysis tells Ask: the profile and preset in use, and the preset's role text. */
export type AnalysisContext = {
    analysisProfile: string | null;
    selectedPresetId: string | null;
    roleText: string;
};

export type SummaryServiceDependencies = {
    llm: Pick<typeof llmClient, 'chat'>;
    sessions: Pick<Repositories['session'], 'touch'>;
    summaries: Pick<Repositories['summary'], 'saveSummary' | 'saveInsight'>;
    presets: Pick<SettingsService, 'getPresets'>;
    windows: Pick<Windows, 'send'>;
    /** config's analysis triggers. */
    triggers: Pick<Settings, 'analysisStep' | 'recapStep' | 'smartTrigger'>;
};

export type SummaryService = ReturnType<typeof createSummaryService>;

// A default preset's prompt may be JSON naming the analysis role.
const RolePromptSchema = z.object({ kind: z.literal('analysis_role'), role: z.string() });

// The analysis answer from WhisperAPP's LLM route: JSON with a list of sections.
const AnalysisEnvelopeSchema = z.object({ sections: z.array(z.unknown()) });
const AnalysisSectionSchema = z.object({ type: z.string(), items: z.array(z.unknown()) });
const SectionItemsSchema = z.array(z.string());

// How each known section type is shown: its items become summary points, or actions with a prefix.
// `keepEmpty` keeps an item that is empty once cleaned, as the old code did for those two types.
type SectionRule =
    | { kind: 'summary' }
    | { kind: 'action'; prefix: string; keepEmpty?: boolean; strip?: RegExp }
    | { kind: 'define' };

const SECTION_RULES: Record<string, SectionRule> = {
    insights: { kind: 'summary' },
    opportunities: { kind: 'summary' },
    strengths: { kind: 'summary' },
    issue_summary: { kind: 'summary' },
    key_concepts: { kind: 'summary' },
    questions: { kind: 'action', prefix: '❓ ', keepEmpty: true },
    buyer_questions: { kind: 'action', prefix: '❓ ' },
    follow_ups: { kind: 'action', prefix: '📈 Sales Follow-Up: ' },
    objections: { kind: 'action', prefix: '❗❗ Objection: ' },
    gaps: { kind: 'action', prefix: '❗❗Gap: ' },
    suggested_questions: { kind: 'action', prefix: '👆 Suggested Question: ' },
    root_causes: { kind: 'action', prefix: '🔎 Root Cause: ' },
    troubleshooting: { kind: 'action', prefix: '🔍 Troubleshooting Step: ' },
    unclear_points: { kind: 'action', prefix: '❓ Clarify: ' },
    study_questions: { kind: 'action', prefix: '📚 Study Question: ' },
    searches: { kind: 'action', prefix: '🌐 Search: ', strip: /^Search:\s*/i },
    defines: { kind: 'define' },
};

type SectionRead = { kind: 'section'; rule: SectionRule; items: string[] } | { kind: 'skip' } | { kind: 'invalid'; reason: string };

// Reads one entry of `sections` the way the untyped code did: an entry of no known type, or whose
// `items` is not a list, is skipped; a null entry, or a known one holding a non-text item, made
// the old code throw, which fell back as if the answer were not JSON.
function readSection(raw: unknown): SectionRead {
    if (raw === null || raw === undefined) return { kind: 'invalid', reason: 'Section is null' };
    const shape = AnalysisSectionSchema.safeParse(raw);
    const rule = shape.success ? SECTION_RULES[shape.data.type] : undefined;
    if (!shape.success || !rule) return { kind: 'skip' };
    const items = SectionItemsSchema.safeParse(shape.data.items);
    if (!items.success) return { kind: 'invalid', reason: 'Section item is not text' };
    return { kind: 'section', rule, items: items.data };
}

// An item as the LLM wrote it, without a leading dash, the outer quotes, and quotes around words.
const cleanItem = ({ item, strip }: { item: string; strip?: RegExp | undefined }): string => {
    const undashed = item.trim().replace(/^-?\s*/, '');
    return (strip ? undashed.replace(strip, '') : undashed).replace(/^"|"$/g, '').replace(/"([^"]+)"/g, '$1');
};

// The term a `defines` item names: the text before any "(" or ":", without end punctuation.
const definedTerm = (term: string): string => {
    const coreTerm = ((term.split('(')[0] ?? '').split(':')[0]?.trim() ?? '').replace(/[.,;:!?]+$/, '');
    return !coreTerm || coreTerm.length < 2 ? term : coreTerm;
};

/** Turns WhisperAPP's analysis answer into what the Listen window shows. */
export function parseAnalysisAnswer({
    responseText,
    previousResult,
    sessionId,
}: {
    responseText: string;
    previousResult: AnalysisResult | null;
    sessionId: SessionId | null;
}): AnalysisResult {
    // Safe fallback when the answer is not the expected JSON: previous data + defaults
    const fallback = (reason: string): AnalysisResult => {
        log.error({ reason, sessionId }, 'JSON parsing failed');
        log.warn({ sessionId }, 'LLM did not return expected JSON. Check prompts/conversation input.');
        if (previousResult) {
            return { ...previousResult, followUps: [...previousResult.followUps, ...DEFAULT_FOLLOW_UPS] };
        }
        return { summary: [], actions: ['✨ What should I say next?', '💬 Suggest follow-up questions'], followUps: [...DEFAULT_FOLLOW_UPS] };
    };

    // Previous results are the default; the new analysis takes priority.
    const structuredData: AnalysisResult = {
        summary: previousResult ? [...previousResult.summary] : [],
        actions: [],
        followUps: [],
        rawLLMOutput: null,
    };

    const trimmedResponse = responseText.trim();
    if (!trimmedResponse) {
        log.info({ sessionId }, 'No response text to parse');
        return structuredData;
    }

    // Extract JSON from common markdown code block wrappers
    let jsonString = trimmedResponse;
    const codeBlock = trimmedResponse.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/i)?.[1];
    if (codeBlock !== undefined) {
        jsonString = codeBlock.trim();
        log.info({ sessionId }, 'Extracted JSON from code block');
    } else if (trimmedResponse.startsWith('```') && trimmedResponse.endsWith('```')) {
        jsonString = trimmedResponse.slice(3, -3).trim();
        log.info({ sessionId }, 'Stripped ``` wrappers for JSON');
    }

    let jsonData: unknown;
    try {
        jsonData = JSON.parse(jsonString);
    } catch (jsonError) {
        return fallback(errorMessage(jsonError));
    }

    const envelope = AnalysisEnvelopeSchema.safeParse(jsonData);
    if (!envelope.success) {
        structuredData.followUps.push(...DEFAULT_FOLLOW_UPS);
        return structuredData;
    }
    log.info({ sessionId, sections: envelope.data.sections.length }, 'JSON parsed successfully');

    for (const rawSection of envelope.data.sections) {
        const section = readSection(rawSection);
        if (section.kind === 'skip') continue;
        if (section.kind === 'invalid') return fallback(section.reason);

        const { rule } = section;
        for (const item of section.items) {
            switch (rule.kind) {
                case 'summary': {
                    const point = cleanItem({ item });
                    if (!point) break;
                    structuredData.summary.unshift(point);
                    if (structuredData.summary.length > 5) structuredData.summary.pop();
                    break;
                }
                case 'action': {
                    const text = cleanItem({ item, strip: rule.strip });
                    if (text || rule.keepEmpty) structuredData.actions.push(`${rule.prefix}${text}`);
                    break;
                }
                case 'define':
                    structuredData.actions.push(`📘 Define ${definedTerm(cleanItem({ item }))}`);
                    break;
            }
        }
    }

    if (structuredData.summary.length === 0 && previousResult) {
        structuredData.summary = previousResult.summary;
    }
    structuredData.rawLLMOutput = jsonData;
    structuredData.followUps.push(...DEFAULT_FOLLOW_UPS);
    return structuredData;
}

// The WhisperAPP analysis profile of a default preset.
function profileForPreset(presetId: string): string {
    switch (presetId) {
        case 'sales':
            return 'sales_analysis';
        case 'recruiting':
            return 'recruiting_analysis';
        case 'customer-support':
            return 'customer_support_analysis';
        case 'school':
            return 'school_analysis';
        default:
            return 'meeting_analysis';
    }
}

function roleFromPrompt(prompt: string): string {
    if (!prompt) return '';
    try {
        const parsed = RolePromptSchema.safeParse(JSON.parse(prompt));
        if (parsed.success) return parsed.data.role || '';
    } catch {
        // not JSON, treat as raw text
    }
    return prompt;
}

function trimToWordLimit({ text, maxWords }: { text: string; maxWords: number }): string {
    if (!text) return '';
    const words = text.trim().split(/\s+/);
    if (words.length <= maxWords) return text.trim();
    return words.slice(0, maxWords).join(' ');
}

// Rough approximation: ~4 chars per token
const roughTokenCount = (text: string): number => Math.ceil(text.length / 4);

/**
 * Listen's live insights: collects the conversation, asks WhisperAPP for an analysis when enough
 * new conversation has come in, saves each round and shows it in the Listen window.
 */
export function createSummaryService({ llm, sessions, summaries, presets, windows, triggers }: SummaryServiceDependencies) {
    let previousAnalysisResult: AnalysisResult | null = null;
    let analysisHistory: AnalysisHistoryEntry[] = [];
    let conversationHistory: string[] = [];
    let currentSessionId: SessionId | null = null;
    // How many utterances were already analysed.
    let lastAnalyzedIndex = 0;
    // The base template id.
    let analysisProfile: string | null = 'meeting_analysis';
    let analysisRound = 0;
    let selectedPresetId: string | null = null;
    let selectedRoleText = '';

    // Asks the LLM for an analysis of the new utterances, saves the summary and keeps the round.
    // Returns the previous result when the request fails.
    const requestAnalysis = async (conversationTexts: string[]): Promise<AnalysisResult | null> => {
        const sessionId = currentSessionId;
        log.info({ sessionId, texts: conversationTexts.length }, 'Analysis requested');
        if (conversationTexts.length === 0) {
            log.info({ sessionId }, 'No conversation texts available for analysis');
            return null;
        }

        analysisRound++;
        // Every action of the earlier rounds, so the LLM does not repeat them.
        const previousItems = analysisHistory.flatMap(entry => ('data' in entry ? entry.data.actions : []));
        log.info({ sessionId, round: analysisRound, previousItems }, 'Analysis round started');

        const profile = analysisProfile || 'meeting_analysis';
        try {
            if (sessionId) await sessions.touch(sessionId);

            const payload = {
                profile,
                role: selectedRoleText,
                userContent: '', // Empty userContent for server-side prompt construction
                context: { previousItems, transcript: conversationTexts.slice(-MAX_TURNS).join('\n') },
            };
            log.info({ sessionId, profile, roleLength: payload.role.length }, 'Sending analysis request to AI');

            const completion = await llm.chat(payload);
            const responseText = completion.content.trim();
            const structuredData = parseAnalysisAnswer({ responseText, previousResult: previousAnalysisResult, sessionId });
            log.info({ sessionId, round: analysisRound, actions: structuredData.actions.length }, 'LLM analysis received');

            if (sessionId) {
                try {
                    await summaries.saveSummary({
                        sessionId,
                        text: responseText,
                        tldr: structuredData.summary.join('\n'),
                        bullet_json: JSON.stringify([]), // Empty array for topic bullets
                        action_json: JSON.stringify(structuredData.actions),
                        model: 'server',
                    });
                } catch (err) {
                    log.error({ err, sessionId }, 'Failed to save summary');
                }
            }

            previousAnalysisResult = structuredData;
            analysisHistory.push({ timestamp: Date.now(), data: structuredData, conversationLength: conversationTexts.length });
            if (analysisHistory.length > 10) analysisHistory.shift();
            log.info({ sessionId, round: analysisRound }, 'Analysis round ended');
            return structuredData;
        } catch (error) {
            log.error({ err: error, sessionId }, 'Error during analysis generation');
            return previousAnalysisResult;
        }
    };

    // Whether the utterances since the last analysis are worth a new one: with the smart trigger,
    // at least three of them and enough text (or many short ones); without it, every
    // `analysisStep` utterances.
    const batchIsReady = (): boolean => {
        const sessionId = currentSessionId;
        const smartCfg = triggers.smartTrigger;
        if (!smartCfg.enabled) {
            const analysisStep = triggers.analysisStep || 5;
            const ready = conversationHistory.length >= analysisStep && conversationHistory.length % analysisStep === 0;
            log.info({ sessionId, shouldAnalyze: ready, total: conversationHistory.length, analysisStep }, 'Fallback step check');
            return ready;
        }

        const sinceLast = conversationHistory.slice(lastAnalyzedIndex);
        const textSince = sinceLast.join(' ');
        const tokenCount = roughTokenCount(textSince);
        const charCount = textSince.length;
        const utteranceCount = sinceLast.length;
        log.info({ sessionId, utteranceCount, charCount, tokenCount, lastAnalyzedIndex }, 'Batch check');

        if (utteranceCount < 3) {
            log.info({ sessionId, utteranceCount }, 'Batch too small (<3 utterances), waiting');
            return false;
        }
        const enoughContent = tokenCount >= (smartCfg.minTokenCount ?? 12) || charCount >= (smartCfg.minCharCount ?? 50);
        const maxWaitHit = utteranceCount >= (smartCfg.maxWaitUtterances ?? 5);
        log.info({ sessionId, enoughContent, charCount, tokenCount, maxWaitHit, utteranceCount }, 'Content check');
        return enoughContent || maxWaitHit;
    };

    const triggerAnalysisIfNeeded = async (): Promise<void> => {
        const sessionId = currentSessionId;
        if (!conversationHistory.length) {
            log.info({ sessionId }, 'No history yet, skipping trigger');
            return;
        }
        if (!batchIsReady()) {
            log.info({ sessionId }, 'Not triggering: batch not ready');
            return;
        }

        // Analyze only new utterances since last analysis. The index moves before the request,
        // so a trigger during it does not analyse the same utterances again.
        const textsToAnalyze = conversationHistory.slice(lastAnalyzedIndex);
        log.info({ sessionId, newUtterances: textsToAnalyze.length, fromIndex: lastAnalyzedIndex }, 'Triggering analysis');
        lastAnalyzedIndex = conversationHistory.length;

        const data = await requestAnalysis(textsToAnalyze);
        if (!data) {
            log.info({ sessionId: currentSessionId }, 'No analysis data returned');
            return;
        }

        if (currentSessionId) {
            try {
                summaries.saveInsight({
                    sessionId: currentSessionId,
                    analysisRound,
                    payload: { summary: data.summary, actions: data.actions, followUps: data.followUps, sections: data.sections ?? [] },
                });
                log.info({ sessionId: currentSessionId, round: analysisRound }, 'Persisted insights round');
            } catch (err) {
                log.error({ err, sessionId: currentSessionId }, 'Failed to persist insights');
            }
        }

        if (conversationHistory.length >= (triggers.recapStep || 15) && !data.actions.some(action => action.toLowerCase() === RECAP_ACTION.toLowerCase())) {
            data.actions.unshift(RECAP_ACTION);
        }

        log.info({ sessionId: currentSessionId }, 'Sending structured data to renderer');
        windows.send({ window: 'listen', channel: 'summary-update', args: [{ ...data, presetId: selectedPresetId }] });
    };

    return {
        setSessionId({ sessionId }: { sessionId: SessionId | null }): void {
            currentSessionId = sessionId;
        },

        /**
         * Set the active analysis preset and cache its role text (trimmed to ~100 words).
         * Accepts null/empty to clear and fall back to base template without role.
         */
        async setAnalysisPreset({ presetId }: { presetId: string | null }): Promise<{ success: true } | { success: false; error: string }> {
            try {
                selectedPresetId = presetId || null;
                if (!presetId) {
                    selectedRoleText = '';
                    analysisProfile = 'meeting_analysis';
                    return { success: false, error: 'preset_not_found' };
                }

                const preset = (await presets.getPresets()).find(p => p.id === presetId);
                if (!preset) {
                    log.warn({ presetId, sessionId: currentSessionId }, 'Analysis preset not found, clearing role');
                    selectedRoleText = '';
                    return { success: false, error: 'preset_not_found' };
                }

                const fullPrompt = preset.prompt + (preset.append_text || '');
                if (preset.is_default === 1) {
                    selectedRoleText = trimToWordLimit({ text: roleFromPrompt(fullPrompt), maxWords: 100 });
                    analysisProfile = profileForPreset(presetId);
                    log.info({ presetId, profile: analysisProfile, sessionId: currentSessionId }, 'Set default analysis preset');
                } else {
                    // A custom preset: WhisperAPP builds the prompt; no role and no base profile.
                    selectedRoleText = '';
                    analysisProfile = null;
                    log.info({ presetId, promptLength: fullPrompt.length, sessionId: currentSessionId }, 'Set custom analysis preset');
                }
                return { success: true };
            } catch (err) {
                log.warn({ err, presetId, sessionId: currentSessionId }, 'Failed to set analysis preset');
                selectedRoleText = '';
                return { success: false, error: errorMessage(err) };
            }
        },

        /** Restores the conversation after a crash, without analysing it again. */
        hydrateConversation({ transcripts }: { transcripts: ReadonlyArray<{ speaker: string | null; text: string | null }> }): void {
            log.info({ sessionId: currentSessionId, transcripts: transcripts.length }, 'Hydrating transcripts without triggering analysis');
            conversationHistory = transcripts.map(t => `${(t.speaker ?? '').toLowerCase()}: ${(t.text ?? '').trim()}`);
            lastAnalyzedIndex = conversationHistory.length;
            log.info({ sessionId: currentSessionId, turns: conversationHistory.length, lastAnalyzedIndex }, 'Hydrated conversation');
        },

        /** Restores the last analysis round after a crash, so the next round builds on it. */
        hydrateInsights({ payload }: { payload: InsightPayload | null | undefined }): void {
            if (!payload) return;
            previousAnalysisResult = payload;
            analysisHistory.push(payload);
            log.info(
                { sessionId: currentSessionId, summaryPoints: payload.summary.length, actions: payload.actions.length },
                'Restored insights'
            );
        },

        /**
         * Adds a finished utterance. The first one shows the Listen window's default actions; once
         * the batch is ready, an analysis runs. Resolves when that analysis is done.
         */
        addConversationTurn({ speaker, text }: { speaker: string; text: string }): Promise<void> {
            const trimmedText = text.trim();
            if (trimmedText.length < 5) {
                log.info({ sessionId: currentSessionId, speaker, chars: trimmedText.length }, 'Skipping short utterance for batching');
                return Promise.resolve();
            }

            conversationHistory.push(`${speaker.toLowerCase()}: ${trimmedText}`);
            log.info({ sessionId: currentSessionId, speaker, total: conversationHistory.length }, 'Added utterance to batch');

            if (conversationHistory.length === 1) {
                // The Listen window shows its default actions once it has text; no LLM call.
                log.info({ sessionId: currentSessionId }, 'First utterance: showing initial UI actions (no LLM call)');
                windows.send({
                    window: 'listen',
                    channel: 'summary-update',
                    args: [{ summary: [], actions: [], followUps: [], presetId: selectedPresetId }],
                });
            }

            return triggerAnalysisIfNeeded();
        },

        getConversationHistory(): string[] {
            return [...conversationHistory];
        },

        resetConversationHistory(): void {
            conversationHistory = [];
            previousAnalysisResult = null;
            analysisHistory = [];
            lastAnalyzedIndex = 0;
            log.info({ sessionId: currentSessionId }, 'Conversation history and analysis state reset');
        },

        getCurrentAnalysisData() {
            return { previousResult: previousAnalysisResult, history: analysisHistory, conversationLength: conversationHistory.length };
        },

        getCurrentContext(): AnalysisContext {
            return { analysisProfile, selectedPresetId, roleText: selectedRoleText };
        },
    };
}
