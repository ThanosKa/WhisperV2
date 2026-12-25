import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { defaultPresetOf } from "@/main/presets/default-presets";
import { createAskSetup, lastQuestion } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
  ask.listen.history = ["me: hi", "them: hello"];
});

afterEach(() => ask.close());

const PRESETS = [
  "meetings",
  "sales",
  "recruiting",
  "customer-support",
  "school",
] as const;

type Row = {
  pill: string;
  profiles: readonly [string, string, string, string, string];
  transcript?: boolean;
  role?: boolean;
};

const each = (suffix: string) =>
  [
    `meeting_${suffix}`,
    `sales_${suffix}`,
    `recruiting_${suffix}`,
    `customer_support_${suffix}`,
    `school_${suffix}`,
  ] as const;

const ROWS: Row[] = [
  {
    pill: "❓ Who owns the launch?",
    profiles: [
      "meeting_question",
      "sales_answer_buyer",
      "recruiting_question",
      "customer_support_question",
      "school_question",
    ],
  },
  {
    pill: "❓ Clarify: the deadline",
    profiles: ["whisper", "whisper", "whisper", "whisper", "school_question"],
  },
  { pill: "📈 Sales Follow-Up: Send pricing", profiles: each("followup") },
  {
    pill: "❗❗ Objection: Price is too high",
    profiles: ["whisper", "sales_objection", "whisper", "whisper", "whisper"],
  },
  {
    pill: "❗❗Gap: No team lead experience",
    profiles: ["whisper", "whisper", "recruiting_gap", "whisper", "whisper"],
  },
  {
    pill: "👆 Suggested Question: Why this role?",
    profiles: [
      "whisper",
      "sales_followup",
      "recruiting_suggested_question",
      "whisper",
      "whisper",
    ],
  },
  {
    pill: "🔎 Root Cause: Login fails",
    profiles: [
      "whisper",
      "whisper",
      "whisper",
      "customer_support_root_cause",
      "whisper",
    ],
  },
  {
    pill: "🔍 Troubleshooting Step: Clear the cache",
    profiles: [
      "whisper",
      "whisper",
      "whisper",
      "customer_support_troubleshooting",
      "whisper",
    ],
  },
  {
    pill: "📚 Study Question: What is entropy?",
    profiles: ["whisper", "whisper", "whisper", "whisper", "school_followup"],
  },
  {
    pill: "📘 Define OKR",
    profiles: each("define"),
    transcript: false,
    role: false,
  },
  {
    pill: "✨ What should I say next?",
    profiles: [
      "meeting_next",
      "sales_next",
      "recruiting_should_say_next",
      "customer_support_next",
      "school_next",
    ],
  },
  { pill: "💬 Suggest follow-up questions", profiles: each("followup") },
  { pill: "✉️ Draft a follow-up email", profiles: each("email") },
  { pill: "✅ Generate action items", profiles: each("actions") },
  { pill: "📝 Show summary", profiles: each("summary"), role: false },
  { pill: "🗒️ Recap meeting so far", profiles: each("recap"), role: false },
  {
    pill: "📈 pricing ideas",
    profiles: ["whisper", "whisper", "whisper", "whisper", "whisper"],
  },
];

const cases = ROWS.flatMap((row) =>
  PRESETS.map((preset, index) => ({
    ...row,
    preset,
    profile: row.profiles[index] ?? "",
  })),
);

describe("what a clicked summary question sends to /api/agent", () => {
  test.each(cases)(
    '"$pill" under the $preset preset',
    async ({ pill, preset, profile, transcript = true, role = true }) => {
      ask.preset.id = preset;

      await ask.askService.askFromSummary({ userPrompt: pill });

      expect(ask.sent()).toHaveLength(1);
      expect(ask.firstSent()).toMatchObject({
        presetId: profile,
        role:
          role && profile !== "whisper"
            ? defaultPresetOf({ presetId: preset })?.prompt
            : null,
      });
      expect(lastQuestion(ask.firstSent()).text).toBe(
        transcript
          ? `<transcription>\nme: hi\nthem: hello\n</transcription>\n\n${pill}`
          : pill,
      );
    },
  );
});
