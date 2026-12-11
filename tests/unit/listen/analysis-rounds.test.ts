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

type Reply = ListenAnswer | "throw";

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
  });
  insights.setSessionId({ sessionId });
};

const say = async (count: number, from = 1) => {
  for (let index = from; index < from + count; index++)
    await insights.addConversationTurn({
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
    insights.hydrateConversation({
      transcripts: [
        { speaker: "Me", text: " we start " },
        { speaker: null, text: null },
      ],
    });
    insights.hydrateInsights({
      payload: {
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
    expect(insights.getConversationHistory()).toEqual([
      "me: we start",
      ": ",
      "me: line 03",
      "them: line 04",
    ]);
  });

  test("shows the restored analysis, with its sections, when the next answer is unreadable", async () => {
    build();
    insights.hydrateConversation({ transcripts: [] });
    insights.hydrateInsights({
      payload: {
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

    insights.resetConversationHistory();
    fallbackReply = answered("not json");
    await say(2, 3);

    expect(insights.getConversationHistory()).toEqual([
      "me: line 03",
      "them: line 04",
    ]);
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
    uid: "",
    title: "Sales",
    prompt,
    is_default: 1,
    created_at: null,
    sync_state: null,
    append_text,
  });

  test("a known preset sends its profile and its role, with the appended text", async () => {
    build({
      presets: {
        list: () => [preset("  Sell well.\n\nAsk for budget.", " Be brief. ")],
      },
    });

    expect(await insights.setAnalysisPreset({ presetId: "sales" })).toEqual({
      success: true,
    });
    await say(2);

    expect(requests[0]).toMatchObject({
      presetId: "sales_analysis",
      role: "Sell well.\n\nAsk for budget. Be brief.",
    });
    expect(insights.getCurrentContext()).toEqual({
      analysisProfile: "sales_analysis",
      selectedPresetId: "sales",
      roleText: "Sell well.\n\nAsk for budget. Be brief.",
    });
    expect(shown().at(-1)?.presetId).toBe("sales");
  });

  test("a role longer than 100 words is cut to its first 100, single spaced", async () => {
    const words = Array.from({ length: 120 }, (_, index) => `w${index}`);
    build({ presets: { list: () => [preset(words.join("\n"))] } });

    await insights.setAnalysisPreset({ presetId: "sales" });

    expect(insights.getCurrentContext().roleText).toBe(
      words.slice(0, 100).join(" "),
    );
  });

  test("no preset sends the meeting profile with no role", async () => {
    build();

    expect(await insights.setAnalysisPreset({ presetId: null })).toEqual({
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
