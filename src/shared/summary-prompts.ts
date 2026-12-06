export const PREFIX = {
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

export type PillKind = keyof typeof PREFIX;

const SEPARATOR: Record<PillKind, string> = {
  question: "",
  clarify: ": ",
  salesFollowUp: ": ",
  objection: ": ",
  gap: ": ",
  suggestedQuestion: ": ",
  rootCause: ": ",
  troubleshooting: ": ",
  studyQuestion: ": ",
  search: ": ",
  define: " ",
};

export const pill = ({ kind, text }: { kind: PillKind; text: string }) =>
  `${PREFIX[kind]}${SEPARATOR[kind]}${text}`;

export type NamedPillKind = Exclude<PillKind, "question">;

export const pillName = ({ kind }: { kind: NamedPillKind }) =>
  PREFIX[kind].replace(/^[^\p{L}]+/u, "").trim();

export const FIXED_PROMPTS = {
  sayNext: "✨ What should I say next?",
  suggestFollowUps: "💬 Suggest follow-up questions",
  recap: "🗒️ Recap meeting so far",
  draftEmail: "✉️ Draft a follow-up email",
  actionItems: "✅ Generate action items",
  showSummary: "📝 Show summary",
} as const;

export const DEFAULT_ACTIONS = [
  FIXED_PROMPTS.sayNext,
  FIXED_PROMPTS.suggestFollowUps,
] as const;

export const DEFAULT_FOLLOW_UPS = [
  FIXED_PROMPTS.draftEmail,
  FIXED_PROMPTS.actionItems,
  FIXED_PROMPTS.showSummary,
] as const;
