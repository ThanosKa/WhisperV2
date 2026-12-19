import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { ListenAnswer, ListenAsk } from "@/main/agent/listen-agent";
import type { Repositories } from "@/main/db/create-repositories";
import { createSessionSummary } from "@/main/listen/summary/session-summary";
import type { ResolvedPreset } from "@/shared/preset";
import type { SessionId } from "@/shared/session-id";
import { openListenDatabase } from "@/tests/support/listen-setup";

const SALES_TEXT = "You help a salesperson close the deal.";
const PERSONALIZATION =
  "I am Eleni at Kypseli Cloud. We sell DeskVault to Aegean Schools.";

const sales = (append_text: string): ResolvedPreset => ({
  id: "sales",
  title: "Sales",
  prompt: SALES_TEXT,
  append_text,
});

const answered: ListenAnswer = {
  kind: "answered",
  text: '{"title":"DeskVault renewal","summary":"Renewal agreed.","key_topics":[],"action_items":[]}',
};

let repositories: Repositories;
let close: () => void;
let sessionId: SessionId;
let asks: ListenAsk[];

const summarize = async ({
  presets,
  presetId,
}: {
  presets: ResolvedPreset[];
  presetId: string | null;
}) => {
  const summary = createSessionSummary({
    listenAgent: {
      answer: async (ask) => {
        asks.push(ask);
        return answered;
      },
    },
    presets: { list: () => presets },
    repositories,
  });
  await summary.write({ sessionId, presetId });
  return asks;
};

beforeEach(() => {
  ({ repositories, close } = openListenDatabase());
  const created = repositories.session.create({
    userId: "user-1",
    type: "listen",
  });
  if (typeof created !== "string") throw new Error("No session created");
  sessionId = created;
  repositories.conversations.record.transcript({
    sessionId,
    stream: "them",
    text: "So we renew desk fault for next year",
  });
  asks = [];
});

afterEach(() => {
  close();
});

describe("the Session summary request", () => {
  test("carries the Personalization of the session's Preset, without the Preset text", async () => {
    const [ask] = await summarize({
      presets: [sales(PERSONALIZATION)],
      presetId: "sales",
    });

    expect(ask).toEqual({
      kind: "summary",
      presetId: "comprehensive_summary",
      personalization: PERSONALIZATION,
      transcript: "Them: So we renew desk fault for next year",
    });
    expect(JSON.stringify(ask)).not.toContain(SALES_TEXT);
  });

  test.each([
    ["the Preset has no Personalization", [sales("  ")], "sales"],
    ["no Preset was chosen", [sales(PERSONALIZATION)], null],
    ["the chosen Preset is gone", [], "sales"],
  ])("carries no Personalization when %s", async (_name, presets, presetId) => {
    const [ask] = await summarize({ presets, presetId });

    expect(ask).toEqual({
      kind: "summary",
      presetId: "comprehensive_summary",
      personalization: "",
      transcript: "Them: So we renew desk fault for next year",
    });
  });
});
