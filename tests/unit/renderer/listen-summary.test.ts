import { describe, expect, test } from "vitest";
import {
  actionLists,
  emptySummary,
  hasAnyContent,
  insightOf,
  insightsTitle,
  summaryReducer,
  summaryText,
  type SummaryAction,
  type SummaryState,
} from "@/renderer/listen/summary-state";

const SAY_NEXT = "✨ What should I say next?";
const FOLLOW_UP = "💬 Suggest follow-up questions";
const RECAP = "🗒️ Recap meeting so far";

const insight = ({
  summary = [],
  actions = [],
  followUps = [],
  presetId = null,
  reply = null,
}: {
  summary?: string[];
  actions?: string[];
  followUps?: string[];
  presetId?: string | null;
  reply?: string | null;
}): SummaryAction => ({
  kind: "insight",
  payload: { summary, actions, followUps, presetId, reply },
});

const run = ({
  actions,
  from = emptySummary,
}: {
  actions: SummaryAction[];
  from?: SummaryState;
}): SummaryState =>
  actions.reduce((state, action) => summaryReducer({ state, action }), from);

describe("the insights", () => {
  test("start empty, with nothing to show", () => {
    expect(hasAnyContent({ state: emptySummary })).toBe(false);
    expect(emptySummary.hasReceivedFirstText).toBe(false);
  });

  test("add every analysis together, newest first, without repeats, and offer the two fixed questions", () => {
    const state = run({
      actions: [
        insight({ summary: ["A"], actions: ["Define X"], followUps: ["F1"] }),
        insight({
          summary: ["B", "A"],
          actions: ["Define Y", "Define X"],
          followUps: ["F2"],
        }),
      ],
    });

    expect(state.allSummary).toEqual(["B", "A"]);
    expect(state.allFollowUps).toEqual(["F2", "F1"]);
    expect(state.allActions).toEqual([
      FOLLOW_UP,
      SAY_NEXT,
      "Define Y",
      "Define X",
    ]);
    expect(state.hasReceivedFirstText).toBe(true);
  });

  test("the fixed questions are separate from the questions the analysis suggests", () => {
    const state = run({
      actions: [insight({ actions: ["📘 Define X", RECAP] })],
    });

    expect(actionLists({ state })).toEqual({
      fixed: [FOLLOW_UP, SAY_NEXT, RECAP],
      scrollable: ["📘 Define X"],
    });
  });

  test("a question the analysis already suggested keeps its place", () => {
    const state = run({
      actions: [insight({ actions: [SAY_NEXT, "Define X"] })],
    });

    expect(state.allActions).toEqual([FOLLOW_UP, "Define X", SAY_NEXT]);
  });

  test("the stored conversation of a resumed session counts as first text and adds the fixed questions in order", () => {
    const state = run({ actions: [{ kind: "history-synced", length: 3 }] });

    expect(state.hasReceivedFirstText).toBe(true);
    expect(state.allActions).toEqual([SAY_NEXT, FOLLOW_UP]);
  });

  test("an empty stored conversation changes nothing", () => {
    expect(run({ actions: [{ kind: "history-synced", length: 0 }] })).toEqual(
      emptySummary,
    );
  });

  test("a new session starts empty, and keeps the preset of the last analysis", () => {
    const state = run({
      actions: [
        insight({ summary: ["A"], actions: ["Define X"], presetId: "sales" }),
        { kind: "reset" },
      ],
    });

    expect(state).toEqual({ ...emptySummary, presetId: "sales" });
  });

  test("after two seconds with no analysis the placeholder actions appear", () => {
    const waiting = run({
      actions: [{ kind: "reset" }, { kind: "await-placeholder" }],
    });
    expect(waiting.awaiting).toBeGreaterThan(0);
    expect(waiting.hasReceivedFirstText).toBe(false);

    const shown = run({
      from: waiting,
      actions: [{ kind: "placeholder-elapsed" }],
    });
    expect(shown.hasReceivedFirstText).toBe(true);
    expect(shown.awaiting).toBe(0);
    expect(shown.allActions).toEqual([FOLLOW_UP, SAY_NEXT]);
  });

  test("an analysis or a stored conversation before then cancels the wait", () => {
    const waiting = run({ actions: [{ kind: "await-placeholder" }] });

    expect(
      run({ from: waiting, actions: [insight({ summary: ["A"] })] }).awaiting,
    ).toBe(0);
    expect(
      run({ from: waiting, actions: [{ kind: "history-synced", length: 1 }] })
        .awaiting,
    ).toBe(0);
    expect(run({ from: waiting, actions: [{ kind: "reset" }] }).awaiting).toBe(
      0,
    );
  });

  test("waiting again restarts the wait, but only once the first text is not yet here", () => {
    const first = run({ actions: [{ kind: "await-placeholder" }] });
    const again = run({
      from: first,
      actions: [{ kind: "reset" }, { kind: "await-placeholder" }],
    });
    expect(again.awaiting).not.toBe(first.awaiting);

    const alreadyWaiting = run({
      from: first,
      actions: [{ kind: "await-placeholder" }],
    });
    expect(alreadyWaiting.awaiting).toBe(first.awaiting);

    const hasText = run({
      actions: [insight({ summary: ["A"] }), { kind: "await-placeholder" }],
    });
    expect(hasText.awaiting).toBe(0);
  });

  test("the placeholder timer does nothing once the first text arrived", () => {
    const state = run({
      actions: [insight({ summary: ["A"] }), { kind: "placeholder-elapsed" }],
    });

    expect(state.allActions).toEqual([FOLLOW_UP, SAY_NEXT]);
  });
});

describe("the insights title", () => {
  const titleOf = ({
    allSummary,
    allActions,
    presetId = null,
  }: {
    allSummary: string[];
    allActions: string[];
    presetId?: string | null;
  }) => insightsTitle({ allSummary, allActions, presetId });

  test("names the preset when there is a summary", () => {
    expect(
      titleOf({ allSummary: ["A"], allActions: [], presetId: "sales" }),
    ).toBe("Sales Insights");
    expect(
      titleOf({ allSummary: ["A"], allActions: [], presetId: "recruiting" }),
    ).toBe("Recruiting Insights");
    expect(
      titleOf({
        allSummary: ["A"],
        allActions: [],
        presetId: "customer-support",
      }),
    ).toBe("Support Insights");
    expect(
      titleOf({ allSummary: ["A"], allActions: [], presetId: "school" }),
    ).toBe("Educational Insights");
    expect(
      titleOf({ allSummary: ["A"], allActions: [], presetId: "meetings" }),
    ).toBe("Meeting Introduction");
    expect(titleOf({ allSummary: ["A"], allActions: [] })).toBe(
      "Meeting Introduction",
    );
  });

  test("with no summary, guesses from the questions, the first match winning", () => {
    expect(titleOf({ allSummary: [], allActions: ["Objection: price"] })).toBe(
      "Sales Insights",
    );
    expect(titleOf({ allSummary: [], allActions: ["Gap in skills"] })).toBe(
      "Recruiting Insights",
    );
    expect(titleOf({ allSummary: [], allActions: ["Root Cause?"] })).toBe(
      "Support Insights",
    );
    expect(titleOf({ allSummary: [], allActions: ["Study Question 1"] })).toBe(
      "Educational Insights",
    );
    expect(titleOf({ allSummary: [], allActions: [SAY_NEXT] })).toBe(
      "Summary Insights",
    );
    expect(titleOf({ allSummary: [], allActions: ["❓ Who owns it?"] })).toBe(
      "Summary Insights",
    );
    expect(titleOf({ allSummary: [], allActions: [] })).toBe(
      "Summary Insights",
    );
  });

  test("with no summary, a sales follow-up from the analysis names the sales insights", () => {
    expect(
      titleOf({
        allSummary: [],
        allActions: ["📈 Sales Follow-Up: Send pricing", SAY_NEXT, FOLLOW_UP],
      }),
    ).toBe("Sales Insights");
  });
});

describe("the copied summary", () => {
  test("is the latest analysis: summary bullets, actions and follow-ups, each in its own section", () => {
    const state = run({
      actions: [
        insight({ summary: ["Old"], actions: ["Old action"] }),
        insight({
          summary: ["A", "B"],
          actions: ["Define X"],
          followUps: ["F1"],
        }),
      ],
    });

    expect(summaryText({ latest: state.latest })).toBe(
      "Current Summary:\n• A\n• B\n\n\nActions:\n▸ Define X\n\n\nFollow-Ups:\n▸ F1",
    );
  });

  test("leaves out the sections with nothing in them, and is empty before any analysis", () => {
    expect(
      summaryText({
        latest: run({ actions: [insight({ actions: ["Define X"] })] }).latest,
      }),
    ).toBe("Actions:\n▸ Define X");
    expect(summaryText({ latest: emptySummary.latest })).toBe("");
  });
});

describe("what shows", () => {
  test("content is a summary, any action, or an action in the latest analysis", () => {
    expect(
      hasAnyContent({ state: run({ actions: [insight({ summary: ["A"] })] }) }),
    ).toBe(true);
    expect(
      hasAnyContent({
        state: run({ actions: [insight({ followUps: ["F"] })] }),
      }),
    ).toBe(true);
  });
});

describe("the Reply", () => {
  const reply = "It's €49 a month, with a 14-day free trial.";

  test("is read from the analysis main sends; anything but text with words in it is none", () => {
    const sent = { summary: [], actions: [], followUps: [], presetId: null };

    expect(insightOf({ payload: { ...sent, reply } }).reply).toBe(reply);
    for (const none of [undefined, "", "  ", 7, null])
      expect(insightOf({ payload: { ...sent, reply: none } }).reply).toBeNull();
  });

  test("only the newest shows: the next analysis replaces it, or clears it when it has none", () => {
    const replied = run({
      actions: [insight({ reply: "An older reply." }), insight({ reply })],
    });
    expect(replied.latest.reply).toBe(reply);

    expect(
      run({ from: replied, actions: [insight({ summary: ["A"] })] }).latest
        .reply,
    ).toBeNull();
  });

  test("is content on its own", () => {
    expect(
      hasAnyContent({ state: run({ actions: [insight({ reply })] }) }),
    ).toBe(true);
  });
});
