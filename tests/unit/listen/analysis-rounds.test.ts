import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import {
  createRepositories,
  type Repositories,
} from "@/main/db/create-repositories";
import {
  createInsightsService,
  type InsightsService,
  type InsightsServiceDependencies,
} from "@/main/listen/summary/insights-service";
import type { ListenAnswer, ListenAsk } from "@/main/agent/listen-agent";
import type { SessionId } from "@/shared/session-id";
import { FIXED_PROMPTS } from "@/shared/summary-prompts";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "@/tests/support/windows-recorder";

const sections = (...list: { type: string; items: string[] }[]) =>
  JSON.stringify({ sections: list });
const answered = (text: string): ListenAnswer => ({ kind: "answered", text });

const pointAnswer = (point: string) =>
  answered(sections({ type: "insights", items: [point] }));
const questionAnswer = answered(
  sections({ type: "questions", items: ["Who owns the launch?"] }),
);

type Reply = ListenAnswer | "throw" | Promise<ListenAnswer>;

const held = () => {
  let release: (answer: ListenAnswer) => void = () => {};
  const answer = new Promise<ListenAnswer>((resolve) => {
    release = resolve;
  });
  return { answer, release };
};

let db: Database.Database;
let repositories: Repositories;
let windows: WindowsRecorder;
let sessionId: SessionId;
let requests: Extract<ListenAsk, { kind: "listen_analysis" }>[];
let replies: Reply[];
let fallbackReply: Reply;
let insights: InsightsService;

const everyTwoTurns: InsightsServiceDependencies["triggers"] = {
  analysisStep: 2,
  recapStep: 15,
  smartTrigger: { enabled: false },
  questionRound: { minWords: 4, minSecondsApart: 10 },
};

const build = ({
  triggers = everyTwoTurns,
  presets = { list: () => [] },
}: {
  triggers?: InsightsServiceDependencies["triggers"];
  presets?: InsightsServiceDependencies["presets"];
} = {}) => {
  insights = createInsightsService({
    listenAgent: {
      answer: async (ask) => {
        if (ask.kind === "listen_analysis") requests.push(ask);
        const reply = replies.shift() ?? fallbackReply;
        if (reply === "throw") throw new Error("agent broke");
        return reply;
      },
    },
    sessions: repositories.session,
    conversations: repositories.conversations,
    presets,
    windows,
    triggers,
    now: Date.now,
  });
  insights.start({ sessionId });
};

const say = async (count: number, from = 1) => {
  for (let index = from; index < from + count; index++)
    await insights.hear({
      stream: index % 2 === 1 ? "me" : "them",
      text: `line ${String(index).padStart(2, "0")}`,
    });
};

const shown = () =>
  windows
    .argsSentTo({ window: "listen", channel: "listen:insights" })
    .map(([update]) => update);

const saved = () =>
  repositories.conversations
    .of(sessionId)
    .insights()
    .map(({ analysis_round, payload }) => ({ analysis_round, payload }));

beforeEach(() => {
  db = openDatabase({ path: ":memory:" });
  repositories = createRepositories({ db });
  const created = repositories.session.create({
    userId: "user-1",
    type: "listen",
  });
  if (typeof created !== "string") throw new Error("No session created");
  sessionId = created;
  windows = createWindowsRecorder({ open: ["listen"] });
  requests = [];
  replies = [];
  fallbackReply = pointAnswer("Plan agreed");
});

afterEach(() => {
  db.close();
});

describe("a round the agent cannot answer", () => {
  test("tells the Listen window why, then shows and saves the last analysis again as the next round", async () => {
    build();
    replies = [
      pointAnswer("Plan agreed"),
      {
        kind: "failed",
        failure: { code: "out_of_credits", message: "No Credits" },
      },
    ];

    await say(4);

    expect(
      windows.argsSentTo({
        window: "listen",
        channel: "listen:analysis-failed",
      }),
    ).toEqual([["out_of_credits"]]);
    const [, first, second] = shown();
    expect(second).toEqual(first);
    expect(saved()).toEqual([
      { analysis_round: 1, payload: expect.anything() },
      { analysis_round: 2, payload: saved()[0]?.payload },
    ]);
  });

  test("as the first round shows and saves nothing, and the next round still counts it", async () => {
    build();
    replies = [
      { kind: "failed", failure: { code: "network", message: "offline" } },
    ];

    await say(2);
    expect(shown()).toEqual([
      { summary: [], actions: [], followUps: [], presetId: null },
    ]);
    expect(saved()).toEqual([]);

    await say(2, 3);
    expect(saved().map((round) => round.analysis_round)).toEqual([2]);
  });

  test("that throws keeps the last analysis without a failure notice", async () => {
    build();
    replies = [pointAnswer("Plan agreed"), "throw"];

    await say(4);

    expect(
      windows.argsSentTo({
        window: "listen",
        channel: "listen:analysis-failed",
      }),
    ).toEqual([]);
    expect(shown().at(-1)?.summary).toEqual(["Plan agreed"]);
    expect(saved().map((round) => round.analysis_round)).toEqual([1, 2]);
  });
});

describe("what a round sends to the model", () => {
  test("the pills of earlier rounds, the recap pill once shown included, though the saved round has no recap", async () => {
    build({ triggers: { ...everyTwoTurns, recapStep: 4 } });
    fallbackReply = questionAnswer;

    await say(6);

    expect(requests.map((request) => request.previousItems)).toEqual([
      [],
      ["❓ Who owns the launch?"],
      [
        "❓ Who owns the launch?",
        FIXED_PROMPTS.recap,
        "❓ Who owns the launch?",
      ],
    ]);
    expect(saved()[1]?.payload.actions).toEqual(["❓ Who owns the launch?"]);
  });

  test("the pills of the last ten rounds only", async () => {
    build({ triggers: { ...everyTwoTurns, analysisStep: 1 } });
    fallbackReply = questionAnswer;

    await say(12);

    expect(requests).toHaveLength(12);
    expect(requests[9]?.previousItems).toHaveLength(9);
    expect(requests[10]?.previousItems).toHaveLength(10);
    expect(requests[11]?.previousItems).toHaveLength(10);
  });

  test("at most the last 30 lines heard since the last round", async () => {
    build({ triggers: { ...everyTwoTurns, analysisStep: 35 } });

    await say(35);

    const lines = requests[0]?.transcript.split("\n");
    expect(lines).toHaveLength(30);
    expect(lines?.[0]).toBe("them: line 06");
    expect(lines?.at(-1)).toBe("me: line 35");
  });
});

describe("a resumed session", () => {
  test("analyses only the lines heard after it, and keeps its restored points until new ones come", async () => {
    build();
    insights.resume({
      sessionId,
      transcripts: [
        { speaker: "Me", text: " we start " },
        { speaker: null, text: null },
      ],
      latest: {
        summary: ["Restored point"],
        actions: [],
        followUps: [],
        sections: [],
      },
    });
    fallbackReply = questionAnswer;

    await say(2, 3);

    expect(requests.map((request) => request.transcript)).toEqual([
      "me: line 03\nthem: line 04",
    ]);
    expect(shown().at(-1)?.summary).toEqual(["Restored point"]);
    expect(insights.lines()).toEqual([
      "me: we start",
      ": ",
      "me: line 03",
      "them: line 04",
    ]);
  });

  test("shows the restored analysis, with its sections, when the next answer is unreadable", async () => {
    build();
    insights.resume({
      sessionId,
      transcripts: [],
      latest: {
        summary: ["Restored point"],
        actions: ["❓ Old question"],
        followUps: [],
        sections: [],
      },
    });
    fallbackReply = answered("not json");

    await say(2);

    expect(shown().at(-1)).toEqual({
      summary: ["Restored point"],
      actions: ["❓ Old question"],
      followUps: [
        FIXED_PROMPTS.draftEmail,
        FIXED_PROMPTS.actionItems,
        FIXED_PROMPTS.showSummary,
      ],
      sections: [],
      presetId: null,
    });
  });
});

describe("a reset", () => {
  test("forgets the lines heard and the last analysis", async () => {
    build();
    fallbackReply = questionAnswer;
    await say(2);

    insights.clear();
    fallbackReply = answered("not json");
    await say(2, 3);

    expect(insights.lines()).toEqual(["me: line 03", "them: line 04"]);
    expect(shown().at(-1)).toEqual({
      summary: [],
      actions: [FIXED_PROMPTS.sayNext, FIXED_PROMPTS.suggestFollowUps],
      followUps: [
        FIXED_PROMPTS.draftEmail,
        FIXED_PROMPTS.actionItems,
        FIXED_PROMPTS.showSummary,
      ],
      presetId: null,
    });
    expect(requests.at(-1)?.previousItems).toEqual([]);
  });
});

describe("the analysis preset", () => {
  const preset = (prompt: string, append_text = "") => ({
    id: "sales",
    title: "Sales",
    prompt,
    append_text,
  });

  test("a known preset sends its profile and its role, with the appended text", async () => {
    build({
      presets: {
        list: () => [preset("  Sell well.\n\nAsk for budget.", "Be brief.")],
      },
    });

    expect(insights.usePreset({ presetId: "sales" })).toEqual({
      success: true,
    });
    await say(2);

    expect(requests[0]).toMatchObject({
      presetId: "sales_analysis",
      role: "Sell well.\n\nAsk for budget. Be brief.",
    });
    expect(insights.preset()).toEqual({
      presetId: "sales",
      profile: "sales_analysis",
      role: "Sell well.\n\nAsk for budget. Be brief.",
    });
    expect(shown().at(-1)?.presetId).toBe("sales");
  });

  test("a long Personalization on School arrives whole after the Preset text", async () => {
    const personalization = Array.from(
      { length: 400 },
      (_, index) => `w${index}`,
    )
      .join(" ")
      .slice(0, 2000);
    build({
      presets: {
        list: () => [
          {
            id: "school",
            title: "School",
            prompt: "Help me study.",
            append_text: personalization,
          },
        ],
      },
    });

    insights.usePreset({ presetId: "school" });
    await say(2);

    expect(requests[0]?.role).toBe(`Help me study. ${personalization}`);
  });

  test("no Personalization sends the Preset text alone", async () => {
    build({ presets: { list: () => [preset("Sell well.")] } });

    insights.usePreset({ presetId: "sales" });
    await say(2);

    expect(requests[0]?.role).toBe("Sell well.");
  });

  test("no preset sends the meeting profile with no role", async () => {
    build();

    expect(insights.usePreset({ presetId: null })).toEqual({
      success: false,
      error: "preset_not_found",
    });
    await say(2);

    expect(requests[0]).toMatchObject({
      presetId: "meeting_analysis",
      role: "",
    });
  });
});

describe("rounds that overlap", () => {
  test("two rounds in flight save their own round numbers", async () => {
    build({ triggers: { ...everyTwoTurns, analysisStep: 1 } });
    const first = held();
    replies = [first.answer];

    const firstRound = insights.hear({ stream: "me", text: "line 01" });
    await insights.hear({ stream: "them", text: "line 02" });
    first.release(pointAnswer("Late point"));
    await firstRound;

    expect(saved().map((round) => round.analysis_round)).toEqual([1, 2]);
  });

  test("a round that ends after another meeting started is saved to its own session and not shown", async () => {
    build({ triggers: { ...everyTwoTurns, analysisStep: 1 } });
    const late = held();
    replies = [late.answer];
    const lateRound = insights.hear({ stream: "me", text: "line 01" });

    const next = repositories.session.create({
      userId: "user-1",
      type: "listen",
    });
    if (typeof next !== "string") throw new Error("No session created");
    insights.start({ sessionId: next });
    late.release(pointAnswer("Late point"));
    await lateRound;

    expect(saved()).toEqual([
      {
        analysis_round: 1,
        payload: expect.objectContaining({ summary: ["Late point"] }),
      },
    ]);
    expect(repositories.conversations.of(next).insights()).toEqual([]);
    expect(shown().map((update) => update.summary)).toEqual([[]]);
  });

  test("a round that ends after a reset is saved but not shown, and leaves the next round nothing to carry", async () => {
    build({ triggers: { ...everyTwoTurns, analysisStep: 1 } });
    const late = held();
    replies = [late.answer];
    const lateRound = insights.hear({ stream: "me", text: "line 01" });

    insights.clear();
    late.release(pointAnswer("Late point"));
    await lateRound;
    replies = [questionAnswer];
    await insights.hear({ stream: "me", text: "line 02" });

    expect(saved().map((round) => round.analysis_round)).toEqual([1, 2]);
    expect(shown().map((update) => update.summary)).toEqual([[], [], []]);
    expect(requests.at(-1)?.previousItems).toEqual([]);
  });
});
