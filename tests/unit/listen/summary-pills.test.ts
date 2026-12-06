import { describe, expect, test } from "vitest";
import { parseAnalysisAnswer } from "@/main/listen/summary/insights-service";

const analysed = (sections: { type: string; items: string[] }[]) =>
  parseAnalysisAnswer({
    responseText: JSON.stringify({ sections }),
    previousResult: null,
    sessionId: null,
  });

const FOLLOW_UPS = [
  "✉️ Draft a follow-up email",
  "✅ Generate action items",
  "📝 Show summary",
];

describe("the questions an analysis offers", () => {
  test("each section type becomes its own pill, in the order it came", () => {
    expect(
      analysed([
        { type: "insights", items: ["Budget is tight"] },
        { type: "questions", items: ["Who owns the launch?"] },
        { type: "buyer_questions", items: ["Is there a discount?"] },
        { type: "follow_ups", items: ["Send pricing"] },
        { type: "objections", items: ["Price is too high"] },
        { type: "gaps", items: ["No team lead experience"] },
        { type: "suggested_questions", items: ["Why this role?"] },
        { type: "root_causes", items: ["Login fails"] },
        { type: "troubleshooting", items: ["Clear the cache"] },
        { type: "unclear_points", items: ["The deadline"] },
        { type: "study_questions", items: ["What is entropy?"] },
        {
          type: "searches",
          items: ["Search: Market size | market size 2026"],
        },
        { type: "defines", items: ["OKR (objectives and key results)"] },
      ]),
    ).toEqual({
      summary: ["Budget is tight"],
      actions: [
        "❓ Who owns the launch?",
        "❓ Is there a discount?",
        "📈 Sales Follow-Up: Send pricing",
        "❗❗ Objection: Price is too high",
        "❗❗Gap: No team lead experience",
        "👆 Suggested Question: Why this role?",
        "🔎 Root Cause: Login fails",
        "🔍 Troubleshooting Step: Clear the cache",
        "❓ Clarify: The deadline",
        "📚 Study Question: What is entropy?",
        "🌐 Search: Market size | market size 2026",
        "📘 Define OKR",
      ],
      followUps: FOLLOW_UPS,
    });
  });

  test("an empty question still shows; other empty items are dropped", () => {
    expect(
      analysed([
        { type: "questions", items: [""] },
        { type: "follow_ups", items: [""] },
      ]).actions,
    ).toEqual(["❓ "]);
  });

  test("an answer that is not JSON offers the fixed questions", () => {
    expect(
      parseAnalysisAnswer({
        responseText: "not json",
        previousResult: null,
        sessionId: null,
      }),
    ).toEqual({
      summary: [],
      actions: ["✨ What should I say next?", "💬 Suggest follow-up questions"],
      followUps: FOLLOW_UPS,
    });
  });
});
