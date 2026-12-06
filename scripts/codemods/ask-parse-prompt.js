#!/usr/bin/env node
const { edit, finish } = require("./lib/edit");

edit({
  id: "R-ASK-01",
  file: "src/main/ask/ask-routing.ts",
  changes: [
    [
      `import { PREFIX } from "@/shared/summary-prompts";`,
      `import {
  FIXED_PROMPTS,
  PREFIX,
  type PillKind,
} from "@/shared/summary-prompts";`,
    ],
    [
      `export function detectIntentFromPill({
  prompt: userPromptRaw,
}: {
  prompt: string;
}): Intent | null {
  const raw = (userPromptRaw || "").trim();
  const lower = raw.toLowerCase();

  if (raw === "✨ What should I say next?") return "next";
  if (raw === "💬 Suggest follow-up questions") return "generic_followup";
  if (raw === "✉️ Draft a follow-up email") return "email";
  if (raw === "✅ Generate action items") return "actions";
  if (raw === "📝 Show summary") return "summary";
  if (raw === "🗒️ Recap meeting so far") return "recap";

  if (/^[\\u{1F310}\\u{1F30D}\\u{1F30E}\\u{1F30F}]?\\s*Search:/iu.test(raw))
    return "search";

  if (raw.startsWith(PREFIX.define)) return "define";
  if (raw.startsWith(PREFIX.salesFollowUp)) return "followup";
  if (raw.startsWith(PREFIX.objection)) return "objection";
  if (raw.startsWith(PREFIX.gap)) return "gaps";
  if (raw.startsWith(PREFIX.suggestedQuestion)) return "suggested_questions";
  if (raw.startsWith(PREFIX.rootCause)) return "root_causes";
  if (raw.startsWith(PREFIX.troubleshooting)) return "troubleshooting";
  if (raw.startsWith(PREFIX.studyQuestion)) return "study_questions";
  if (raw.startsWith(PREFIX.clarify)) return "unclear";

  if (raw.startsWith(PREFIX.question)) return "question";

  if (raw.startsWith(\`\${PREFIX.search}:\`)) return "search";
  if (raw.toLowerCase().startsWith("search:")) return "search";

  if (lower.includes("what should i say next")) return "next";`,
      `const SEARCH_PILL = \`\${PREFIX.search}:\`;

export type ParsedPrompt = {
  intent: Intent | null;
  query: string;
  forceSearch: boolean;
};

export function parsePrompt({ prompt }: { prompt: string }): ParsedPrompt {
  const raw = prompt.trim();
  const intent = intentOf({ raw });
  if (!raw.startsWith(SEARCH_PILL))
    return { intent, query: raw, forceSearch: false };
  const [label = "", query] = raw
    .slice(SEARCH_PILL.length)
    .trim()
    .split("|");
  return { intent, query: (query ?? label).trim(), forceSearch: true };
}

const FIXED_INTENTS = new Map<string, Intent>([
  [FIXED_PROMPTS.sayNext, "next"],
  [FIXED_PROMPTS.suggestFollowUps, "generic_followup"],
  [FIXED_PROMPTS.draftEmail, "email"],
  [FIXED_PROMPTS.actionItems, "actions"],
  [FIXED_PROMPTS.showSummary, "summary"],
  [FIXED_PROMPTS.recap, "recap"],
]);

const SEARCH = /^[\\u{1F310}\\u{1F30D}\\u{1F30E}\\u{1F30F}]?\\s*Search:/iu;

const PILL_INTENTS: [kind: Exclude<PillKind, "search">, intent: Intent][] = [
  ["define", "define"],
  ["salesFollowUp", "followup"],
  ["objection", "objection"],
  ["gap", "gaps"],
  ["suggestedQuestion", "suggested_questions"],
  ["rootCause", "root_causes"],
  ["troubleshooting", "troubleshooting"],
  ["studyQuestion", "study_questions"],
  ["clarify", "unclear"],
  ["question", "question"],
];

function intentOf({ raw }: { raw: string }): Intent | null {
  const fixed = FIXED_INTENTS.get(raw);
  if (fixed !== undefined) return fixed;
  if (SEARCH.test(raw)) return "search";
  const pill = PILL_INTENTS.find(([kind]) => raw.startsWith(PREFIX[kind]));
  if (pill !== undefined) return pill[1];

  const lower = raw.toLowerCase();
  if (lower.includes("what should i say next")) return "next";`,
    ],
  ],
});

edit({
  id: "R-ASK-02",
  file: "src/main/ask/ask-service.ts",
  changes: [
    [
      `  detectIntentFromPill,
  expandInsightRequest,`,
      `  expandInsightRequest,
  parsePrompt,`,
    ],
    [
      `    const userPrompt = rawPrompt.trim();
    const conversationHistoryRaw = listenHistory.getConversationHistory();

    const isSuggestedSearch = userPrompt.startsWith("🌐 Search:");
    let actualPrompt = userPrompt;
    const searchForce = webSearchEnabled || isSuggestedSearch;

    if (isSuggestedSearch) {
      const [label = "", query] = userPrompt
        .replace("🌐 Search:", "")
        .trim()
        .split("|");
      actualPrompt = (query ?? label).trim();
    }
`,
      `    const conversationHistoryRaw = listenHistory.getConversationHistory();

    const parsed = parsePrompt({ prompt: rawPrompt });
    let actualPrompt = parsed.query;
    const searchForce = webSearchEnabled || parsed.forceSearch;
`,
    ],
    [
      `        detectIntentFromPill({ prompt: userPrompt }) || expansion.mode;`,
      `        parsed.intent || expansion.mode;`,
    ],
  ],
});
finish();
