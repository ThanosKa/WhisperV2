export const PILL_PREFIX = {
  question: "❓ ",
  clarify: "❓ Clarify",
  salesFollowUp: "📈 Sales Follow-Up",
  objection: "❗❗ Objection",
  gap: "❗❗Gap",
  suggestedQuestion: "👆 Suggested Question",
  rootCause: "🔎 Root Cause",
  troubleshooting: "🔍 Troubleshooting Step",
  studyQuestion: "📚 Study Question",
  search: "🌐 Search",
  define: "📘 Define",
} as const;

/** The pill that asks Ask to define a term: `📘 Define <term>`. */
export const definePill = ({ term }: { term: string }): string =>
  `${PILL_PREFIX.define} ${term}`;
