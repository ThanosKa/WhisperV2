import { describe, expect, test } from "vitest";
import {
  nextAnalysis,
  readAnswer,
  type Analysis,
} from "@/main/listen/summary/analysis-answer";

const analysisOf = ({
  answer,
  latest,
}: {
  answer: string;
  latest: Analysis | null;
}) => nextAnalysis({ reading: readAnswer(answer), latest });

const analysed = (sections: { type: string; items: string[] }[]) =>
  analysisOf({ answer: JSON.stringify({ sections }), latest: null });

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
    expect(analysisOf({ answer: "not json", latest: null })).toEqual({
      summary: [],
      actions: ["✨ What should I say next?", "💬 Suggest follow-up questions"],
      followUps: FOLLOW_UPS,
    });
  });
});

describe("reading an answer", () => {
  const earlier = {
    summary: ["p1", "p2"],
    actions: ["❓ Old question"],
    followUps: FOLLOW_UPS,
  };
  const read = (answer: string) => analysisOf({ answer, latest: earlier });

  test("an empty answer keeps the earlier points and offers nothing", () => {
    expect(read("  ")).toEqual({
      summary: ["p1", "p2"],
      actions: [],
      followUps: [],
    });
  });

  test("JSON inside a code fence is read", () => {
    expect(
      read(
        'Here:\n```json\n{"sections":[{"type":"gaps","items":["No owner"]}]}\n```',
      ).actions,
    ).toEqual(["❗❗Gap: No owner"]);
  });

  test("an answer with no sections list keeps the earlier points and offers the follow-ups", () => {
    expect(read("```\n[1]\n```")).toEqual({
      summary: ["p1", "p2"],
      actions: [],
      followUps: FOLLOW_UPS,
    });
  });

  test("an unreadable answer keeps the earlier analysis and adds the follow-ups again", () => {
    expect(read("not json")).toEqual({
      summary: ["p1", "p2"],
      actions: ["❓ Old question"],
      followUps: [...FOLLOW_UPS, ...FOLLOW_UPS],
    });
  });

  test("a null section, or a known section with an item that is not text, makes the answer unreadable", () => {
    const unreadable = {
      summary: ["p1", "p2"],
      actions: ["❓ Old question"],
      followUps: [...FOLLOW_UPS, ...FOLLOW_UPS],
    };
    expect(read(JSON.stringify({ sections: [null] }))).toEqual(unreadable);
    expect(
      read(JSON.stringify({ sections: [{ type: "gaps", items: [1] }] })),
    ).toEqual(unreadable);
  });

  test("an unknown or malformed section is skipped", () => {
    expect(
      read(
        JSON.stringify({
          sections: [
            { type: "weather", items: [1] },
            { type: "gaps", items: "No owner" },
            { items: ["No type"] },
            { type: "gaps", items: ["No owner"] },
          ],
        }),
      ).actions,
    ).toEqual(["❗❗Gap: No owner"]);
  });

  test("new points come first, before the earlier ones, at most five", () => {
    expect(
      read(
        JSON.stringify({
          sections: [
            { type: "insights", items: ["a", "b", "  "] },
            { type: "strengths", items: ["c", "d"] },
          ],
        }),
      ).summary,
    ).toEqual(["d", "c", "b", "a", "p1"]);
  });

  test("an item loses its dash and its quotes", () => {
    expect(
      analysed([{ type: "insights", items: ['  - "Budget" is "tight"  '] }])
        .summary,
    ).toEqual(["Budget is tight"]);
  });

  test("a defined term is cut at its explanation, unless that leaves under two characters", () => {
    expect(
      analysed([
        {
          type: "defines",
          items: ["OKR: objectives (and key results).", "X (unknown)", ""],
        },
      ]).actions,
    ).toEqual(["📘 Define OKR", "📘 Define X (unknown)", "📘 Define "]);
  });
});

describe("the Reply", () => {
  const reply = "It's €49 a month, with a 14-day free trial.";

  test("the reply section's sentence is the Reply, apart from the points and the questions", () => {
    expect(
      analysed([
        { type: "reply", items: [`"${reply}"`] },
        { type: "insights", items: ["Asks about price"] },
        { type: "questions", items: ["Is there a discount?"] },
      ]),
    ).toEqual({
      summary: ["Asks about price"],
      actions: ["❓ Is there a discount?"],
      followUps: FOLLOW_UPS,
      reply,
    });
  });

  test.each([
    { case: "no reply section", sections: [] },
    { case: "an empty reply", sections: [{ type: "reply", items: [] }] },
    { case: "a blank reply", sections: [{ type: "reply", items: ["  "] }] },
  ])("$case gives no Reply", ({ sections }) => {
    expect(analysed(sections)).not.toHaveProperty("reply");
  });

  test("a reply that is not text makes the answer unreadable", () => {
    expect(
      analysisOf({
        answer: JSON.stringify({ sections: [{ type: "reply", items: [7] }] }),
        latest: null,
      }),
    ).toEqual({
      summary: [],
      actions: ["✨ What should I say next?", "💬 Suggest follow-up questions"],
      followUps: FOLLOW_UPS,
    });
  });

  test("the next answer drops the earlier Reply, even when it keeps the earlier analysis", () => {
    const latest = {
      summary: ["p1"],
      actions: ["❓ Old question"],
      followUps: FOLLOW_UPS,
      reply,
    };

    for (const answer of [
      JSON.stringify({ sections: [{ type: "insights", items: ["p2"] }] }),
      "not json",
      "  ",
      "[1]",
    ])
      expect(analysisOf({ answer, latest })).not.toHaveProperty("reply");
  });
});
