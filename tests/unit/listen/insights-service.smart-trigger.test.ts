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
import type { ListenAsk } from "@/main/agent/listen-agent";
import type { SessionId } from "@/shared/session-id";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "@/tests/support/windows-recorder";

const insightAnswer = JSON.stringify({
  sections: [{ type: "insights", items: ["The team agreed on a plan"] }],
});
let answer: string;
let fails: boolean;

let repositories: Repositories;
let windows: WindowsRecorder;
let requests: ListenAsk[];
let sessionId: SessionId;
let insights: InsightsService;
let clock: number;

const defaultTriggers: InsightsServiceDependencies["triggers"] = {
  analysisStep: 5,
  recapStep: 15,
  smartTrigger: {
    enabled: true,
    minTokenCount: 12,
    minCharCount: 80,
    maxWaitUtterances: 6,
  },
  questionRound: { minWords: 4, minSecondsApart: 10 },
};

const build = (
  triggers = defaultTriggers,
  presets: InsightsServiceDependencies["presets"] = {
    list: () => [],
  },
) => {
  insights = createInsightsService({
    listenAgent: {
      answer: async (ask) => {
        requests.push(ask);
        return fails
          ? {
              kind: "failed",
              failure: { code: "network", message: "No answer" },
            }
          : { kind: "answered", text: answer };
      },
    },
    sessions: repositories.session,
    conversations: repositories.conversations,
    presets,
    windows,
    triggers,
    now: () => clock,
  });
  insights.start({ sessionId });
  return insights;
};

const short = "okay.";
const medium = "word word word word word";
const long = "detailed insight ".repeat(8).trim();

const say = async (texts: string[]) => {
  for (const [index, text] of texts.entries()) {
    await insights.hear({
      stream: index % 2 === 0 ? "me" : "them",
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
  fails = false;
  clock = 1_000_000;
});

afterEach(() => {
  db.close();
});

describe("with the smart trigger", () => {
  test("needs at least three utterances, even when the first ones are long", async () => {
    build();

    await say([long, medium]);
    expect(requests).toHaveLength(0);

    await insights.hear({ stream: "me", text: short });
    expect(requests).toHaveLength(1);
  });

  test("three short utterances wait for more content", async () => {
    build();

    await say([short, short, short]);
    expect(requests).toHaveLength(0);

    await insights.hear({ stream: "them", text: long });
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

    await insights.hear({ stream: "them", text: short });
    expect(requests).toHaveLength(1);
  });

  test("the next analysis sends only the utterances since the last one, and the actions so far", async () => {
    build();
    await say([short, short, long]);

    await say(["second batch one", "second batch two", long]);

    expect(requests).toHaveLength(2);
    expect(requests[1]).toMatchObject({
      transcript: `me: second batch one\nthem: second batch two\nme: ${long}`,
      previousItems: [],
    });
  });
});

describe("a question from the other side", () => {
  const question = "How much does the plan cost per month?";

  test("starts a Question round at once with the fresh lines", async () => {
    build();

    await insights.hear({ stream: "me", text: medium });
    await insights.hear({ stream: "them", text: question });

    expect(requests).toMatchObject([
      { transcript: `me: ${medium}\nthem: ${question}` },
    ]);
    expect(
      repositories.conversations
        .of(sessionId)
        .insights()
        .map((round) => round.analysis_round),
    ).toEqual([1]);
  });

  test("sends the question line as the question to reply to, and an ordinary round sends none", async () => {
    build();

    await insights.hear({ stream: "them", text: question });
    await say([short, short, long]);

    expect(requests).toMatchObject([
      { question: `them: ${question}` },
      { question: null },
    ]);
  });

  test("shows the Reply above the points and saves it with its round, and the next ordinary round clears it", async () => {
    const reply = "It's €49 a month, with a 14-day free trial.";
    answer = JSON.stringify({
      sections: [
        { type: "reply", items: [reply] },
        { type: "insights", items: ["Asks about price"] },
      ],
    });
    build();
    await insights.hear({ stream: "them", text: question });

    answer = insightAnswer;
    await say([short, short, long]);

    const shown = windows
      .argsSentTo({ window: "listen", channel: "listen:insights" })
      .map(([update]) => update);
    expect(shown.at(-2)).toMatchObject({ reply });
    expect(shown.at(-1)).not.toHaveProperty("reply");
    expect(
      repositories.conversations
        .of(sessionId)
        .insights()
        .map((round) => round.payload.reply),
    ).toEqual([reply, undefined]);
  });

  test("a Question round that fails clears the Reply", async () => {
    answer = JSON.stringify({
      sections: [{ type: "reply", items: ["We ship on Friday."] }],
    });
    build();
    await insights.hear({ stream: "them", text: question });

    fails = true;
    clock += 10_000;
    await insights.hear({ stream: "them", text: question });

    const shown = windows
      .argsSentTo({ window: "listen", channel: "listen:insights" })
      .map(([update]) => update);
    expect(shown.at(-2)).toMatchObject({ reply: "We ship on Friday." });
    expect(shown.at(-1)).not.toHaveProperty("reply");
  });

  test.each([
    "Πόσο κοστίζει το πακέτο τον μήνα;",
    "Πόσο κοστίζει το πακέτο τον μήνα\u037E",
    "How much is it per month\uFF1F",
  ])("ends in any question mark: %s", async (text) => {
    build();

    await insights.hear({ stream: "them", text });

    expect(requests).toHaveLength(1);
  });

  test.each([
    { case: "a question from me", stream: "me", text: question },
    { case: "a three-word question", stream: "them", text: "You know, right?" },
    {
      case: "a line without a question mark",
      stream: "them",
      text: "How much does the plan cost per month",
    },
  ] as const)(
    "$case waits for the ordinary trigger",
    async ({ stream, text }) => {
      build();

      await insights.hear({ stream, text });

      expect(requests).toHaveLength(0);
    },
  );

  test("a second question within ten seconds of a round waits, and one after ten seconds starts a round", async () => {
    build();
    await insights.hear({ stream: "them", text: question });

    clock += 9_999;
    await insights.hear({ stream: "them", text: question });
    expect(requests).toHaveLength(1);

    clock += 1;
    await insights.hear({ stream: "them", text: question });
    expect(requests).toHaveLength(2);
  });

  test("an ordinary round also starts the ten seconds", async () => {
    build();
    await say([short, short, long]);
    expect(requests).toHaveLength(1);

    clock += 5_000;
    await insights.hear({ stream: "them", text: question });

    expect(requests).toHaveLength(1);
  });

  test("resets the ordinary trigger's count of fresh lines", async () => {
    build();
    await say([long, long]);
    await insights.hear({ stream: "them", text: question });
    expect(requests).toHaveLength(1);

    await say([long, long]);
    expect(requests).toHaveLength(1);

    await insights.hear({ stream: "me", text: long });
    expect(requests).toHaveLength(2);
    expect(requests[1]).toMatchObject({
      transcript: `me: ${long}\nthem: ${long}\nme: ${long}`,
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

    await insights.hear({ stream: "me", text: medium });
    expect(requests).toHaveLength(0);
    await insights.hear({ stream: "them", text: medium });
    expect(requests).toHaveLength(1);
    await insights.hear({ stream: "me", text: medium });
    expect(requests).toHaveLength(1);
  });
});

describe("each turn", () => {
  test("an utterance shorter than five characters is left out", async () => {
    build();

    await insights.hear({ stream: "me", text: "ok" });
    expect(insights.lines()).toEqual([]);

    await insights.hear({ stream: "me", text: "great idea" });
    expect(insights.lines()).toEqual(["me: great idea"]);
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
    title: "Sales",
    prompt: "You are a real-time AI sales assistant.",
    append_text: "",
  };

  test("an unknown preset after a known one sends the meeting profile and no role (B21)", async () => {
    build(defaultTriggers, { list: () => [sales] });

    expect(insights.usePreset({ presetId: "sales" })).toEqual({
      success: true,
    });
    expect(insights.usePreset({ presetId: "no-such-preset" })).toEqual({
      success: false,
      error: "preset_not_found",
    });
    await say([short, short, long]);

    expect(requests).toMatchObject([
      { presetId: "meeting_analysis", role: "" },
    ]);
    expect(insights.preset()).toEqual({
      presetId: null,
      profile: "meeting_analysis",
      role: "",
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

describe("rounds whose answers arrive out of order", () => {
  test("an older round answering after a newer one is saved, but neither shown nor kept as the latest", async () => {
    const held: ((text: string) => void)[] = [];
    insights = createInsightsService({
      listenAgent: {
        answer: (ask) => {
          requests.push(ask);
          return new Promise((resolve) => {
            held.push((text) => resolve({ kind: "answered", text }));
          });
        },
      },
      sessions: repositories.session,
      conversations: repositories.conversations,
      presets: { list: () => [] },
      windows,
      triggers: defaultTriggers,
      now: () => clock,
    });
    insights.start({ sessionId });
    const reply = "It's €49 a month, with a 14-day free trial.";

    await say([short, short]);
    const smartRound = insights.hear({ stream: "me", text: long });
    clock += 10_000;
    const questionRound = insights.hear({
      stream: "them",
      text: "How much does the plan cost per month?",
    });
    expect(requests).toHaveLength(2);

    held[1]?.(
      JSON.stringify({
        sections: [
          { type: "reply", items: [reply] },
          { type: "insights", items: ["Asks about price"] },
        ],
      }),
    );
    await questionRound;
    held[0]?.(
      JSON.stringify({
        sections: [{ type: "insights", items: ["An older point"] }],
      }),
    );
    await smartRound;

    const shown = windows
      .argsSentTo({ window: "listen", channel: "listen:insights" })
      .map(([update]) => update);
    expect(shown).toHaveLength(2);
    expect(shown.at(-1)).toMatchObject({
      reply,
      summary: ["Asks about price"],
    });
    expect(insights.latest()).toMatchObject({
      reply,
      summary: ["Asks about price"],
    });
    const saved = repositories.conversations.of(sessionId).insights();
    expect(saved.map((round) => round.analysis_round)).toEqual(
      expect.arrayContaining([1, 2]),
    );
    expect(
      saved.find((round) => round.analysis_round === 1)?.payload.summary,
    ).toContain("An older point");
  });
});
