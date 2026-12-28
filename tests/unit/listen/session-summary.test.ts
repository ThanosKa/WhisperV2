import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { ListenAnswer, ListenAsk } from "@/main/agent/listen-agent";
import type { Repositories } from "@/main/db/create-repositories";
import { createSessionSummary } from "@/main/listen/summary/session-summary";
import type { Presets } from "@/main/presets/presets";
import type { SessionId } from "@/shared/session-id";
import { chosenPreset } from "@/tests/support/chosen-preset";
import { openListenDatabase, signedIn } from "@/tests/support/listen-setup";

const PERSONALIZATION =
  "I am Eleni at Kypseli Cloud. We sell DeskVault to Aegean Schools.";

const answered: ListenAnswer = {
  kind: "answered",
  text: '{"title":"DeskVault renewal","summary":"Renewal agreed.","key_topics":[],"action_items":[]}',
};

let repositories: Repositories;
let close: () => void;
let sessionId: SessionId;
let asks: ListenAsk[];

const summarize = async (presets: Pick<Presets, "current">) => {
  const summary = createSessionSummary({
    listenAgent: {
      answer: async (ask) => {
        asks.push(ask);
        return answered;
      },
    },
    presets,
    repositories,
    currentUser: () => signedIn,
  });
  await summary.write({ sessionId });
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
  test("carries the chosen Preset's Personalization, without the Preset text", async () => {
    const [ask] = await summarize(
      chosenPreset({ id: "sales", personalization: ` ${PERSONALIZATION}\n` }),
    );

    expect(ask).toEqual({
      kind: "summary",
      presetId: "comprehensive_summary",
      personalization: PERSONALIZATION,
      transcript: "Them: So we renew desk fault for next year",
    });
  });

  test("carries no Personalization when the Preset has none", async () => {
    const [ask] = await summarize(
      chosenPreset({ id: "sales", personalization: "  " }),
    );

    expect(ask).toMatchObject({ personalization: "" });
  });
});
