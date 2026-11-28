// The action pills, a text protocol between two features: the Listen analysis writes each action as
// a pill (summaryService), the Listen window shows it, and a click sends the same text to Ask, which
// reads its intent from the prefix (askRouting). Both sides take the prefixes from here.

export const PILL_PREFIX = {
    question: '❓ ',
    clarify: '❓ Clarify',
    salesFollowUp: '📈 Sales Follow-Up',
    objection: '❗❗ Objection',
    gap: '❗❗Gap',
    suggestedQuestion: '👆 Suggested Question',
    rootCause: '🔎 Root Cause',
    troubleshooting: '🔍 Troubleshooting Step',
    studyQuestion: '📚 Study Question',
    search: '🌐 Search',
    define: '📘 Define',
} as const;

/** The pill that asks Ask to define a term: `📘 Define <term>`. */
export const definePill = ({ term }: { term: string }): string => `${PILL_PREFIX.define} ${term}`;
