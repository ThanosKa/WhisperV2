import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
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
import type { LlmPayload } from "@/main/llm/llm-client";
import type { SessionId } from "@/shared/session-id";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "@/tests/support/windows-recorder";

const insightAnswer = JSON.stringify({
  sections: [{ type: "insights", items: ["The team agreed on a plan"] }],
});
let answer: string;

let repositories: Repositories;
let windows: WindowsRecorder;
let requests: LlmPayload[];
let sessionId: SessionId;
let insights: InsightsService;

const defaultTriggers: InsightsServiceDependencies["triggers"] = {
  analysisStep: 5,
  recapStep: 15,
  smartTrigger: {
    enabled: true,
    minTokenCount: 12,
    minCharCount: 80,
    maxWaitUtterances: 6,
  },
};

const build = (
  triggers = defaultTriggers,
  presets: InsightsServiceDependencies["presets"] = {
    list: () => [],
  },
) => {
  insights = createInsightsService({
    llm: {
      chat: async (payload) => {
        requests.push(payload);
        return { content: answer };
      },
    },
    sessions: repositories.session,
    conversations: repositories.conversations,
    presets,
    windows,
    triggers,
  });
  insights.setSessionId({ sessionId });
  return insights;
};

const short = "okay.";
const medium = "word word word word word";
const long = "detailed insight ".repeat(8).trim();

const say = async (texts: string[]) => {
  for (const [index, text] of texts.entries()) {
    await insights.addConversationTurn({
      speaker: index % 2 === 0 ? "Me" : "Them",
      text,
    });
  }
};

let db: Database.Database;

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
  answer = insightAnswer;
});

afterEach(() => {
  db.close();
});

describe("with the smart trigger", () => {
  test("needs at least three utterances, even when the first ones are long", async () => {
    build();

    await say([long, medium]);
    expect(requests).toHaveLength(0);

    await insights.addConversationTurn({ speaker: "Me", text: short });
    expect(requests).toHaveLength(1);
  });

  test("three short utterances wait for more content", async () => {
    build();

    await say([short, short, short]);
    expect(requests).toHaveLength(0);

    await insights.addConversationTurn({ speaker: "Them", text: long });
    expect(requests).toHaveLength(1);
  });

  test("short, short, long is enough for an analysis", async () => {
    build();

    await say([short, short, long]);

    expect(requests).toHaveLength(1);
  });

  test("six utterances force an analysis even when each says little", async () => {
    build({
      ...defaultTriggers,
      smartTrigger: {
        enabled: true,
        minTokenCount: 1000,
        minCharCount: 1000,
        maxWaitUtterances: 6,
      },
    });

    await say([short, short, short, short, short]);
    expect(requests).toHaveLength(0);

    await insights.addConversationTurn({ speaker: "Them", text: short });
    expect(requests).toHaveLength(1);
  });

  test("the next analysis sends only the utterances since the last one, and the actions so far", async () => {
    build();
    await say([short, short, long]);

    await say(["second batch one", "second batch two", long]);

    expect(requests).toHaveLength(2);
    expect(requests[1]).toMatchObject({
      context: {
        transcript: `me: second batch one\nthem: second batch two\nme: ${long}`,
        previousItems: [],
      },
    });
  });
});

describe("without the smart trigger", () => {
  test("analyses every analysisStep utterances", async () => {
    build({
      ...defaultTriggers,
      smartTrigger: { enabled: false },
      analysisStep: 2,
    });

    await insights.addConversationTurn({ speaker: "Me", text: medium });
    expect(requests).toHaveLength(0);
    await insights.addConversationTurn({ speaker: "Them", text: medium });
    expect(requests).toHaveLength(1);
    await insights.addConversationTurn({ speaker: "Me", text: medium });
    expect(requests).toHaveLength(1);
  });
});

describe("each turn", () => {
  test("an utterance shorter than five characters is left out", async () => {
    build();

    await insights.addConversationTurn({ speaker: "Me", text: "ok" });
    expect(insights.getConversationHistory()).toEqual([]);

    await insights.addConversationTurn({ speaker: "Me", text: "great idea" });
    expect(insights.getConversationHistory()).toEqual(["me: great idea"]);
  });

  test("an analysis is shown in the Listen window and saved for recovery", async () => {
    build();

    await say([short, short, long]);

    expect(
      windows
        .argsSentTo({ window: "listen", channel: "listen:insights" })
        .map(([update]) => update),
    ).toEqual([
      { summary: [], actions: [], followUps: [], presetId: null },
      expect.objectContaining({
        summary: ["The team agreed on a plan"],
        presetId: null,
      }),
    ]);
    expect(repositories.conversations.of(sessionId).insights()).toEqual([
      expect.objectContaining({
        analysis_round: 1,
        payload: expect.objectContaining({
          summary: ["The team agreed on a plan"],
        }),
      }),
    ]);
  });
});

describe("the analysis preset", () => {
  const sales = {
    id: "sales",
    uid: "",
    title: "Sales",
    prompt: "You are a real-time AI sales assistant.",
    is_default: 1,
    created_at: null,
    sync_state: null,
    append_text: "",
  };

  test("an unknown preset after a known one sends the meeting profile and no role (B21)", async () => {
    build(defaultTriggers, { list: () => [sales] });

    expect(await insights.setAnalysisPreset({ presetId: "sales" })).toEqual({
      success: true,
    });
    expect(
      await insights.setAnalysisPreset({ presetId: "no-such-preset" }),
    ).toEqual({ success: false, error: "preset_not_found" });
    await say([short, short, long]);

    expect(requests).toMatchObject([{ profile: "meeting_analysis", role: "" }]);
    expect(insights.getCurrentContext()).toEqual({
      analysisProfile: "meeting_analysis",
      selectedPresetId: null,
      roleText: "",
    });
  });
});

describe("a session resumed after a restart (B26)", () => {
  const saved = (line: string) => ({
    summary: [line],
    actions: [],
    followUps: [],
    sections: [],
  });

  test("numbers its next analysis round after the saved ones, so recovery reads it as the latest", async () => {
    repositories.conversations.record.insights({
      sessionId,
      analysisRound: 1,
      payload: saved("Round one"),
    });
    repositories.conversations.record.insights({
      sessionId,
      analysisRound: 2,
      payload: saved("Round two"),
    });
    build();

    await say([short, short, long]);

    await vi.waitFor(() =>
      expect(repositories.conversations.of(sessionId).insights()).toHaveLength(
        3,
      ),
    );
    const rounds = repositories.conversations.of(sessionId).insights();
    expect(rounds.map((round) => round.analysis_round)).toEqual([1, 2, 3]);
    expect(rounds.at(-1)?.payload.summary).toEqual([
      "The team agreed on a plan",
    ]);
  });

  test("an analysis round saves no session summary: only Done or finalize writes one (B10)", async () => {
    build();

    await say([short, short, long]);

    await vi.waitFor(() =>
      expect(repositories.conversations.of(sessionId).insights()).toHaveLength(
        1,
      ),
    );
    expect(repositories.conversations.of(sessionId).summary()).toBeNull();
  });
});

describe("the recap pill", () => {
  test("leads the actions once the meeting reaches recapStep utterances, and not before", async () => {
    answer = JSON.stringify({
      sections: [{ type: "questions", items: ["Who owns the launch?"] }],
    });
    build({
      ...defaultTriggers,
      smartTrigger: { enabled: false },
      analysisStep: 2,
      recapStep: 4,
    });

    await say([medium, medium, medium, medium]);

    expect(
      windows
        .argsSentTo({ window: "listen", channel: "listen:insights" })
        .map(([update]) => update.actions)
        .slice(1),
    ).toEqual([
      ["❓ Who owns the launch?"],
      ["🗒️ Recap meeting so far", "❓ Who owns the launch?"],
    ]);
  });
});
