import { PILL_PREFIX } from '../llm/actionPills';
import { profilePresetOf, type ProfilePreset } from '../llm/presetProfiles';

// How Ask picks the server prompt for a question: the intent from a pill's label or the words of
// the question, then the profile for that intent and the Listen preset. Pure functions.

/** What a question asks for. `default` is a question with no known intent; it gets the generic profile. */
export type Intent =
    | 'next'
    | 'generic_followup'
    | 'followup'
    | 'email'
    | 'actions'
    | 'summary'
    | 'recap'
    | 'search'
    | 'define'
    | 'question'
    | 'buyer_question'
    | 'objection'
    | 'gaps'
    | 'suggested_questions'
    | 'root_causes'
    | 'troubleshooting'
    | 'study_questions'
    | 'unclear'
    | 'default';

type ProfileTable = Partial<Record<Intent, string>>;

/** The intent from a pill's label or prefix, checked before the words of the question; `null` when none matches. */
export function detectIntentFromPill({ prompt: userPromptRaw }: { prompt: string }): Intent | null {
    const raw = (userPromptRaw || '').trim();
    const lower = raw.toLowerCase();

    // Exact common defaults
    if (raw === '✨ What should I say next?') return 'next';
    if (raw === '💬 Suggest follow-up questions') return 'generic_followup';
    if (raw === '✉️ Draft a follow-up email') return 'email';
    if (raw === '✅ Generate action items') return 'actions';
    if (raw === '📝 Show summary') return 'summary';
    if (raw === '🗒️ Recap meeting so far') return 'recap';

    // Search intent - handle variations of globe emoji and spacing
    if (/^[\u{1F310}\u{1F30D}\u{1F30E}\u{1F30F}]?\s*Search:/iu.test(raw)) return 'search';

    // The pills the Listen analysis writes (llm/actionPills.ts)
    if (raw.startsWith(PILL_PREFIX.define)) return 'define';
    if (raw.startsWith(PILL_PREFIX.salesFollowUp)) return 'followup';
    if (raw.startsWith(PILL_PREFIX.objection)) return 'objection';
    if (raw.startsWith(PILL_PREFIX.gap)) return 'gaps';
    if (raw.startsWith(PILL_PREFIX.suggestedQuestion)) return 'suggested_questions';
    if (raw.startsWith(PILL_PREFIX.rootCause)) return 'root_causes';
    if (raw.startsWith(PILL_PREFIX.troubleshooting)) return 'troubleshooting';
    if (raw.startsWith(PILL_PREFIX.studyQuestion)) return 'study_questions';
    if (raw.startsWith(PILL_PREFIX.clarify)) return 'unclear';

    // Generic question pill (placed last so Clarify takes precedence)
    if (raw.startsWith(PILL_PREFIX.question)) return 'question';

    // Search intent for suggested searches
    if (raw.startsWith(`${PILL_PREFIX.search}:`)) return 'search';
    if (raw.toLowerCase().startsWith('search:')) return 'search';

    // Heuristic fallbacks (if labels localized or slightly edited)
    if (lower.includes('what should i say next')) return 'next';
    if (lower.includes('follow-up')) return 'generic_followup';
    if (lower.includes('action item')) return 'actions';
    if (lower.includes('recap')) return 'recap';
    if (lower.includes('summary')) return 'summary';
    if (lower.includes('email')) return 'email';
    if (lower.includes('root cause')) return 'root_causes';
    if (lower.includes('troubleshooting')) return 'troubleshooting';

    return null;
}

/** The server profile for an intent under a preset, and whether the transcript and the role go with it. */
export function resolveProfileForIntent({ intent, presetId }: { intent: Intent; presetId: string | null }) {
    // Centralized, low-risk routing table
    const MAP: Record<ProfilePreset, ProfileTable> = {
        meeting: {
            next: 'meeting_next',
            generic_followup: 'meeting_followup',
            followup: 'meeting_followup',
            define: 'meeting_define',
            question: 'meeting_question',
            actions: 'meeting_actions',
            summary: 'meeting_summary',
            recap: 'meeting_recap',
            email: 'meeting_email',
            search: 'meeting_search',
        },
        sales: {
            next: 'sales_next',
            generic_followup: 'sales_followup',
            followup: 'sales_followup',
            define: 'sales_define',
            question: 'sales_answer_buyer',
            objection: 'sales_objection',
            suggested_questions: 'sales_followup',
            actions: 'sales_actions',
            summary: 'sales_summary',
            recap: 'sales_recap',
            email: 'sales_email',
            search: 'sales_search',
        },
        recruiting: {
            next: 'recruiting_should_say_next',
            generic_followup: 'recruiting_followup',
            followup: 'recruiting_followup',
            define: 'recruiting_define',
            question: 'recruiting_question',
            suggested_questions: 'recruiting_suggested_question',
            gaps: 'recruiting_gap',
            actions: 'recruiting_actions',
            summary: 'recruiting_summary',
            recap: 'recruiting_recap',
            email: 'recruiting_email',
            search: 'recruiting_search',
        },
        customer_support: {
            next: 'customer_support_next',
            generic_followup: 'customer_support_followup',
            followup: 'customer_support_followup',
            define: 'customer_support_define',
            question: 'customer_support_question',
            root_causes: 'customer_support_root_cause',
            troubleshooting: 'customer_support_troubleshooting',
            actions: 'customer_support_actions',
            summary: 'customer_support_summary',
            recap: 'customer_support_recap',
            email: 'customer_support_email',
            search: 'customer_support_search',
        },
        school: {
            next: 'school_next',
            generic_followup: 'school_followup',
            followup: 'school_followup',
            define: 'school_define',
            question: 'school_question',
            study_questions: 'school_followup',
            unclear: 'school_question',
            actions: 'school_actions',
            summary: 'school_summary',
            recap: 'school_recap',
            email: 'school_email',
            search: 'school_search',
        },
    };

    const table = MAP[profilePresetOf({ presetId: (presetId || '').trim() })];
    const profileToUse = table[intent] || MAP.meeting[intent] || 'whisper';

    // Conversation context policy per intent
    const intentsWithoutContext = new Set<Intent>(['define']);
    const useConversationContext = !intentsWithoutContext.has(intent);

    // Actions that should NOT receive role context (keep objective/factual)
    const intentsWithoutRole = new Set<Intent>(['define', 'recap', 'summary']);
    const shouldIncludeRole = !intentsWithoutRole.has(intent);

    return { profileToUse, useConversationContext, shouldIncludeRole };
}

/** A session title from the question: its first sentence, at most twelve words, emoji removed. */
export function deriveTitleFromPrompt({ prompt }: { prompt: string }): string {
    try {
        const raw = (prompt || '').replace(/[\p{Emoji}\p{Extended_Pictographic}]/gu, '').trim();
        if (!raw) return '';
        // Use first sentence or up to ~12 words
        const sentence = raw.split(/(?<=[\.\!\?])\s+/)[0] || raw;
        const words = sentence.split(/\s+/).slice(0, 12).join(' ');
        const cleaned = words
            .replace(/[\r\n]+/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim();
        // Capitalize first letter
        return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    } catch {
        return '';
    }
}

/** The intent from the words of a question, used when no pill label matches. */
export function expandInsightRequest({ prompt: userPromptRaw }: { prompt: string }): { mode: Intent } {
    const text = (userPromptRaw || '').toLowerCase();
    const stripEmoji = (value: string) => value.replace(/[\p{Emoji}\p{Extended_Pictographic}]/gu, '').trim();
    const normalized = stripEmoji(text);

    // Draft follow-up email
    if (normalized.includes('draft') && normalized.includes('email')) {
        return { mode: 'email' };
    }

    // Define term (📘 Define "...")
    const defineQuoted = normalized.match(/define\s+"([^"]+)"/);
    if (normalized.startsWith('📘') || normalized.startsWith('define') || defineQuoted) {
        const raw = (userPromptRaw || '').trim();
        const fromQuotes = raw.match(/"([^"]+)"/);
        let term =
            fromQuotes?.[1] ||
            raw
                .replace(/^📘\s*/i, '')
                .replace(/^define\s*/i, '')
                .replace(/"/g, '')
                .trim();
        term = term.replace(/^about\s+/i, '').trim();
        if (term && term.length > 1) {
            return { mode: 'define' };
        }
    }

    // Generate action items
    if (normalized.includes('action') && normalized.includes('item')) {
        return { mode: 'actions' };
    }

    // Show summary
    if (normalized.includes('show summary') || normalized === 'summary' || normalized.includes('summar')) {
        return { mode: 'summary' };
    }

    // Recap meeting so far
    if (normalized.includes('recap') && normalized.includes('meeting')) {
        return { mode: 'recap' };
    }

    // What should I say next (enhanced for support)
    if (
        normalized.includes('what should i say next') ||
        normalized.includes('what to say next') ||
        normalized.includes('next support step') ||
        normalized.includes('what to respond') ||
        normalized.includes('support next action')
    ) {
        return { mode: 'next' }; // Now catches support variants
    }

    // Suggest follow-up questions
    if (normalized.includes('suggest follow-up') || normalized.includes('follow-up questions') || normalized.includes('💬')) {
        return { mode: 'generic_followup' };
    }
    if (normalized.includes('sales follow-up') || normalized.includes('💡') || normalized.includes('📈')) {
        return { mode: 'followup' };
    }
    if (normalized.includes('buyer asks') || normalized.includes('them asks')) {
        return { mode: 'buyer_question' };
    }
    if (normalized.includes('address objection') || normalized.includes('🔄')) {
        return { mode: 'objection' };
    }
    if (normalized.includes('objection') || normalized.includes('‼️')) {
        return { mode: 'objection' };
    }
    if (normalized.includes('gap') || normalized.includes('🔍')) {
        return { mode: 'gaps' };
    } else if (normalized.includes('root cause') || normalized.includes('🔎')) {
        return { mode: 'root_causes' };
    } else if (normalized.includes('clarify') || normalized.includes('❓ clarify')) {
        return { mode: 'unclear' };
    } else if (normalized.includes('study question') || normalized.includes('📚')) {
        return { mode: 'study_questions' };
    } else if (normalized.includes('troubleshooting') || normalized.includes('🛠️')) {
        return { mode: 'troubleshooting' };
    } else if (normalized.includes('suggested question') || normalized.includes('💡 suggested')) {
        return { mode: 'suggested_questions' };
    }

    return { mode: 'default' };
}
