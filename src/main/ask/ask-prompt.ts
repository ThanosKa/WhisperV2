import { SESSION_TITLE_MAX_LENGTH } from "@/shared/session-title";
import { z } from "zod";
import { FIXED_PROMPTS, PREFIX, type PillKind } from "@/shared/summary-prompts";
import {
  profileOf,
  type AnalysisProfile,
  type DefaultPresetId,
} from "@/main/presets/default-presets";

export const IntentSchema = z.enum([
  "next",
  "generic_followup",
  "followup",
  "email",
  "actions",
  "summary",
  "recap",
  "define",
  "question",
  "buyer_question",
  "objection",
  "gaps",
  "suggested_questions",
  "root_causes",
  "troubleshooting",
  "study_questions",
  "unclear",
  "default",
]);
export type Intent = z.infer<typeof IntentSchema>;

type ProfileTable = Partial<Record<Intent, string>>;

export type ParsedPrompt = { intent: Intent | null; query: string };

export function parsePrompt({ prompt }: { prompt: string }): ParsedPrompt {
  const raw = prompt.trim();
  return { intent: intentOf({ raw }), query: raw };
}

const FIXED_INTENTS = new Map<string, Intent>([
  [FIXED_PROMPTS.sayNext, "next"],
  [FIXED_PROMPTS.suggestFollowUps, "generic_followup"],
  [FIXED_PROMPTS.draftEmail, "email"],
  [FIXED_PROMPTS.actionItems, "actions"],
  [FIXED_PROMPTS.showSummary, "summary"],
  [FIXED_PROMPTS.recap, "recap"],
]);

const PILL_INTENTS: [kind: PillKind, intent: Intent][] = [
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
  const pill = PILL_INTENTS.find(([kind]) => raw.startsWith(PREFIX[kind]));
  if (pill !== undefined) return pill[1];

  const lower = raw.toLowerCase();
  if (lower.includes("what should i say next")) return "next";
  if (lower.includes("follow-up")) return "generic_followup";
  if (lower.includes("action item")) return "actions";
  if (lower.includes("recap")) return "recap";
  if (lower.includes("summary")) return "summary";
  if (lower.includes("email")) return "email";
  if (lower.includes("root cause")) return "root_causes";
  if (lower.includes("troubleshooting")) return "troubleshooting";

  return null;
}

const INTENTS_WITHOUT_TRANSCRIPT = new Set<Intent>(["define"]);
const INTENTS_WITHOUT_ROLE = new Set<Intent>(["define", "recap", "summary"]);

export const goesWithTranscript = (intent: Intent): boolean =>
  !INTENTS_WITHOUT_TRANSCRIPT.has(intent);

export function resolveProfileForIntent({
  intent,
  presetId,
}: {
  intent: Intent;
  presetId: DefaultPresetId;
}): { profile: string; withRole: boolean } | null {
  const MAP: Record<AnalysisProfile, ProfileTable> = {
    meeting: {
      next: "meeting_next",
      generic_followup: "meeting_followup",
      followup: "meeting_followup",
      define: "meeting_define",
      question: "meeting_question",
      actions: "meeting_actions",
      summary: "meeting_summary",
      recap: "meeting_recap",
      email: "meeting_email",
    },
    sales: {
      next: "sales_next",
      generic_followup: "sales_followup",
      followup: "sales_followup",
      define: "sales_define",
      question: "sales_answer_buyer",
      objection: "sales_objection",
      suggested_questions: "sales_followup",
      actions: "sales_actions",
      summary: "sales_summary",
      recap: "sales_recap",
      email: "sales_email",
    },
    recruiting: {
      next: "recruiting_should_say_next",
      generic_followup: "recruiting_followup",
      followup: "recruiting_followup",
      define: "recruiting_define",
      question: "recruiting_question",
      suggested_questions: "recruiting_suggested_question",
      gaps: "recruiting_gap",
      actions: "recruiting_actions",
      summary: "recruiting_summary",
      recap: "recruiting_recap",
      email: "recruiting_email",
    },
    customer_support: {
      next: "customer_support_next",
      generic_followup: "customer_support_followup",
      followup: "customer_support_followup",
      define: "customer_support_define",
      question: "customer_support_question",
      root_causes: "customer_support_root_cause",
      troubleshooting: "customer_support_troubleshooting",
      actions: "customer_support_actions",
      summary: "customer_support_summary",
      recap: "customer_support_recap",
      email: "customer_support_email",
    },
    school: {
      next: "school_next",
      generic_followup: "school_followup",
      followup: "school_followup",
      define: "school_define",
      question: "school_question",
      study_questions: "school_followup",
      unclear: "school_question",
      actions: "school_actions",
      summary: "school_summary",
      recap: "school_recap",
      email: "school_email",
    },
  };

  const profile = MAP[profileOf({ presetId })][intent] ?? MAP.meeting[intent];
  if (profile === undefined) return null;
  return { profile, withRole: !INTENTS_WITHOUT_ROLE.has(intent) };
}

const EMOJI =
  /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u{FE0F}|\u{200D}|\u{20E3}|[\u{E0020}-\u{E007F}]/gu;

export const cutTitle = (title: string): string =>
  title
    .slice(0, SESSION_TITLE_MAX_LENGTH)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trim();

export function deriveTitleFromPrompt({ prompt }: { prompt: string }): string {
  const raw = (prompt || "").replace(EMOJI, "").trim();
  if (!raw) return "";
  const sentence = raw.split(/(?<=[.!?])\s+/)[0] || raw;
  const words = sentence.split(/\s+/).slice(0, 12).join(" ");
  const cleaned = words
    .replace(/[\r\n]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cutTitle(cleaned.charAt(0).toUpperCase() + cleaned.slice(1));
}

export function intentFromText({ prompt: userPromptRaw }: { prompt: string }): {
  mode: Intent;
} {
  const text = (userPromptRaw || "").toLowerCase();
  const stripEmoji = (value: string) => value.replace(EMOJI, "").trim();
  const normalized = stripEmoji(text);

  if (normalized.includes("draft") && normalized.includes("email")) {
    return { mode: "email" };
  }

  const defineQuoted = normalized.match(/define\s+"([^"]+)"/);
  if (normalized.startsWith("define") || defineQuoted) {
    const raw = (userPromptRaw || "").trim();
    const fromQuotes = raw.match(/"([^"]+)"/);
    let term =
      fromQuotes?.[1] ||
      raw
        .replace(/^📘\s*/i, "")
        .replace(/^define\s*/i, "")
        .replace(/"/g, "")
        .trim();
    term = term.replace(/^about\s+/i, "").trim();
    if (term && term.length > 1) {
      return { mode: "define" };
    }
  }

  if (normalized.includes("action") && normalized.includes("item")) {
    return { mode: "actions" };
  }

  if (
    normalized.includes("show summary") ||
    normalized === "summary" ||
    normalized.includes("summar")
  ) {
    return { mode: "summary" };
  }

  if (normalized.includes("recap") && normalized.includes("meeting")) {
    return { mode: "recap" };
  }

  if (
    normalized.includes("what should i say next") ||
    normalized.includes("what to say next") ||
    normalized.includes("next support step") ||
    normalized.includes("what to respond") ||
    normalized.includes("support next action")
  ) {
    return { mode: "next" };
  }

  if (
    normalized.includes("suggest follow-up") ||
    normalized.includes("follow-up questions")
  ) {
    return { mode: "generic_followup" };
  }
  if (normalized.includes("sales follow-up")) {
    return { mode: "followup" };
  }
  if (normalized.includes("buyer asks") || normalized.includes("them asks")) {
    return { mode: "buyer_question" };
  }
  if (normalized.includes("address objection")) {
    return { mode: "objection" };
  }
  if (normalized.includes("objection")) {
    return { mode: "objection" };
  }
  if (normalized.includes("gap")) {
    return { mode: "gaps" };
  } else if (normalized.includes("root cause")) {
    return { mode: "root_causes" };
  } else if (normalized.includes("clarify")) {
    return { mode: "unclear" };
  } else if (normalized.includes("study question")) {
    return { mode: "study_questions" };
  } else if (normalized.includes("troubleshooting")) {
    return { mode: "troubleshooting" };
  } else if (normalized.includes("suggested question")) {
    return { mode: "suggested_questions" };
  }

  return { mode: "default" };
}
