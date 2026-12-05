import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import { createSessionRepository } from "@/main/db/repositories/session";
import {
  createUserRepository,
  mergeCloudPlan,
} from "@/main/db/repositories/user";
import { createPresetRepository } from "@/main/db/repositories/preset";
import { createAskRepository } from "@/main/ask/ask-repository";
import { createSttRepository } from "@/main/listen/stt/stt-repository";
import { createSummaryRepository } from "@/main/listen/summary/summary-repository";
import { createInsightsRepository } from "@/main/listen/summary/insights-repository";
import { createSettingsRepository } from "@/main/settings/settings-repository";

let db: Database.Database;

beforeEach(() => {
  db = openDatabase({ path: ":memory:" });
});

afterEach(() => {
  db.close();
});

const newUser = (uid: string) => ({
  uid,
  displayName: `Name of ${uid}`,
  email: `${uid}@example.com`,
});

describe("session repository", () => {
  test("a user only gets their own sessions back", () => {
    const users = createUserRepository({ db });
    const sessions = createSessionRepository({ db });
    users.findOrCreate(newUser("ann"));
    users.findOrCreate(newUser("bob"));
    const annId = sessions.create({ userId: "ann", type: "ask" });
    sessions.create({ userId: "bob", type: "listen" });

    expect(
      sessions.getAllByUserId({ userId: "ann" }).map((row) => row.id),
    ).toEqual([annId]);
    expect(sessions.getAllByUserId({ userId: "carl" })).toEqual([]);
  });

  test("without a user it creates nothing and returns nothing", () => {
    const sessions = createSessionRepository({ db });

    expect(sessions.create({ userId: null })).toBeNull();
    expect(sessions.getOrCreateActive({ userId: null })).toBeNull();
    expect(sessions.getAllByUserId({ userId: null })).toEqual([]);
    expect(
      sessions.findLatestUnfinishedListen({ userId: null }),
    ).toBeUndefined();
    expect(sessions.endAllActiveSessions({ userId: null })).toEqual({
      changes: 0,
    });
    expect(db.prepare("SELECT COUNT(*) AS n FROM sessions").get()).toEqual({
      n: 0,
    });
  });

  test("getOrCreateActive reuses the open session and promotes ask to listen", () => {
    const sessions = createSessionRepository({ db });
    const askId = sessions.getOrCreateActive({
      userId: "ann",
      requestedType: "ask",
    });
    const listenId = sessions.getOrCreateActive({
      userId: "ann",
      requestedType: "listen",
    });

    expect(listenId).toBe(askId);
    expect(askId && sessions.getById(askId)?.session_type).toBe("listen");
    expect(
      sessions.getOrCreateActive({ userId: "bob", requestedType: "ask" }),
    ).not.toBe(askId);
  });

  test("ending all active sessions leaves other users open", () => {
    const sessions = createSessionRepository({ db });
    const annId = sessions.create({ userId: "ann" });
    const bobId = sessions.create({ userId: "bob" });

    expect(sessions.endAllActiveSessions({ userId: "ann" })).toEqual({
      changes: 1,
    });
    expect(annId && sessions.getById(annId)?.ended_at).toEqual(
      expect.any(Number),
    );
    expect(bobId && sessions.getById(bobId)?.ended_at).toBeNull();
  });

  test("the latest unfinished listen session belongs to the asking user", () => {
    const sessions = createSessionRepository({ db });
    const annId = sessions.create({ userId: "ann", type: "listen" });
    sessions.create({ userId: "bob", type: "listen" });
    sessions.create({ userId: "ann", type: "ask" });

    expect(sessions.findLatestUnfinishedListen({ userId: "ann" })?.id).toBe(
      annId,
    );
    expect(
      sessions.findLatestUnfinishedListen({ userId: "carl" }),
    ).toBeUndefined();
  });

  test("deleting a session removes its messages and transcripts", () => {
    const sessions = createSessionRepository({ db });
    const sessionId = sessions.create({ userId: "ann" });
    if (!sessionId) throw new Error("no session");
    createAskRepository({ db }).addAiMessage({
      sessionId,
      role: "user",
      content: "hi",
    });
    createSttRepository({ db }).addTranscript({
      sessionId,
      speaker: "Me",
      text: "hello",
    });
    sessions.deleteWithRelatedData(sessionId);

    expect(sessions.getById(sessionId)).toBeUndefined();
    expect(
      createAskRepository({ db }).getAllAiMessagesBySessionId(sessionId),
    ).toEqual([]);
    expect(
      createSttRepository({ db }).getAllTranscriptsBySessionId(sessionId),
    ).toEqual([]);
  });
});

describe("user repository", () => {
  test("findOrCreate stores the user and getById reads it back for that id only", () => {
    const users = createUserRepository({ db });
    users.findOrCreate(newUser("ann"));

    expect(users.getById({ userId: "ann" })).toMatchObject({
      uid: "ann",
      display_name: "Name of ann",
      email: "ann@example.com",
    });
    expect(users.getById({ userId: "bob" })).toBeUndefined();
    expect(users.getById({ userId: null })).toBeNull();
  });

  test("update changes one user and does nothing without a user", () => {
    const users = createUserRepository({ db });
    users.findOrCreate(newUser("ann"));
    users.findOrCreate(newUser("bob"));

    expect(users.update({ userId: "ann", displayName: "Anna" })).toEqual({
      changes: 1,
    });
    expect(users.update({ userId: null, displayName: "Nobody" })).toBeNull();
    expect(users.getById({ userId: "ann" })?.display_name).toBe("Anna");
    expect(users.getById({ userId: "bob" })?.display_name).toBe("Name of bob");
  });

  test("deleteById removes that user, their sessions and custom presets, and no one else", () => {
    const users = createUserRepository({ db });
    const sessions = createSessionRepository({ db });
    users.findOrCreate(newUser("ann"));
    users.findOrCreate(newUser("bob"));
    sessions.create({ userId: "ann" });
    const bobSession = sessions.create({ userId: "bob" });
    db.prepare(
      "INSERT INTO prompt_presets (id, uid, title, prompt, is_default) VALUES ('p-ann', 'ann', 'Mine', 'x', 0)",
    ).run();

    users.deleteById({ userId: "ann" });

    expect(users.getById({ userId: "ann" })).toBeUndefined();
    expect(sessions.getAllByUserId({ userId: "ann" })).toEqual([]);
    expect(
      db
        .prepare("SELECT COUNT(*) AS n FROM prompt_presets WHERE uid = 'ann'")
        .get(),
    ).toEqual({ n: 0 });
    expect(bobSession && sessions.getById(bobSession)).toBeDefined();
    expect(users.getById({ userId: "bob" })).toBeDefined();
  });

  test("mergeCloudPlan adds the plan to a local row, or builds a row from the cloud profile", () => {
    const row = {
      uid: "ann",
      display_name: "Ann",
      email: "a@x.com",
      created_at: 1,
      auto_update_enabled: 1,
    };

    expect(
      mergeCloudPlan({
        row,
        cloud: { uid: "ann", plan: "pro", apiQuota: { used: 1 } },
      }),
    ).toEqual({
      ...row,
      plan: "pro",
      apiQuota: { used: 1 },
    });
    expect(
      mergeCloudPlan({
        row: undefined,
        cloud: {
          uid: "ann",
          displayName: "Ann",
          email: "a@x.com",
          plan: "pro",
        },
      }),
    ).toEqual({
      uid: "ann",
      display_name: "Ann",
      email: "a@x.com",
      plan: "pro",
      apiQuota: null,
    });
    expect(mergeCloudPlan({ row, cloud: { uid: "ann" } })).toBe(row);
    expect(mergeCloudPlan({ row, cloud: null })).toBe(row);
  });
});

describe("preset repository", () => {
  const addCustom = ({
    id,
    uid,
    title,
  }: {
    id: string;
    uid: string;
    title: string;
  }) =>
    db
      .prepare(
        "INSERT INTO prompt_presets (id, uid, title, prompt, is_default, append_text) VALUES (?, ?, ?, 'prompt', 0, '')",
      )
      .run(id, uid, title);

  test("a user sees the default presets and their own, never another user's", () => {
    const presets = createPresetRepository({ db });
    addCustom({ id: "a1", uid: "ann", title: "Ann preset" });
    addCustom({ id: "b1", uid: "bob", title: "Bob preset" });

    const titles = presets
      .getPresets({ userId: "ann" })
      .map((preset) => preset.title);
    expect(titles).toContain("Ann preset");
    expect(titles).not.toContain("Bob preset");
    expect(
      presets
        .getPresets({ userId: null })
        .every((preset) => preset.is_default === 1),
    ).toBe(true);
  });

  test("a user cannot update or find another user's preset", () => {
    const presets = createPresetRepository({ db });
    addCustom({ id: "a1", uid: "ann", title: "Ann preset" });

    expect(
      presets.findUserPresetByTitle({ title: "ann PRESET", userId: "ann" })?.id,
    ).toBe("a1");
    expect(
      presets.findUserPresetByTitle({ title: "Ann preset", userId: "bob" }),
    ).toBeNull();
    expect(() =>
      presets.update({
        id: "a1",
        changes: { title: "Hacked", prompt: "x" },
        userId: "bob",
      }),
    ).toThrow("Preset not found or permission denied.");
    expect(
      presets.update({
        id: "a1",
        changes: { title: "Renamed", prompt: "x" },
        userId: "ann",
      }),
    ).toEqual({ changes: 1 });
  });

  test("append text on a default preset is stored per user", () => {
    const presets = createPresetRepository({ db });
    const [defaultPreset] = presets.getPresets({ userId: "ann" });
    if (!defaultPreset) throw new Error("no default preset");

    presets.update({
      id: defaultPreset.id,
      changes: { append_text: "Ann only" },
      userId: "ann",
    });

    expect(
      presets.getById({ id: defaultPreset.id, userId: "ann" })?.append_text,
    ).toBe("Ann only");
    expect(
      presets.getById({ id: defaultPreset.id, userId: "bob" })?.append_text,
    ).toBe("");
  });

  test("a title change on a default preset changes it for no one (B11)", () => {
    const presets = createPresetRepository({ db });

    presets.update({
      id: "sales",
      changes: { title: "Renamed" },
      userId: "ann",
    });

    const titleFor = (userId: string) =>
      presets.getPresets({ userId }).find((preset) => preset.id === "sales")
        ?.title;
    expect(titleFor("ann")).toBe("Sales");
    expect(titleFor("bob")).toBe("Sales");
  });

  test("a default preset's prompt is the shipped text, whatever an older release stored (B12)", () => {
    db.prepare(
      "UPDATE prompt_presets SET prompt = 'old' WHERE id = 'sales'",
    ).run();

    const sales = createPresetRepository({ db })
      .getPresets({ userId: "ann" })
      .find((preset) => preset.id === "sales");

    expect(sales?.prompt).toMatch(/^You are a real-time AI sales assistant/);
  });

  test("a custom preset row is never offered (B21)", () => {
    addCustom({ id: "a1", uid: "ann", title: "Ann preset" });

    expect(
      createPresetRepository({ db })
        .getPresets({ userId: "ann" })
        .map((preset) => preset.id),
    ).toEqual([
      "customer-support",
      "meetings",
      "recruiting",
      "sales",
      "school",
    ]);
  });
});

describe("ask, stt, summary and insights repositories", () => {
  test("they save and read rows by session id", async () => {
    const sessionId = createSessionRepository({ db }).create({ userId: "ann" });
    if (!sessionId) throw new Error("no session");

    createAskRepository({ db }).addAiMessage({
      sessionId,
      role: "user",
      content: "question",
    });
    createSttRepository({ db }).addTranscript({
      sessionId,
      speaker: "Me",
      text: "words",
    });
    await createSummaryRepository({ db }).saveSummary({
      sessionId,
      tldr: "short",
      text: "long",
      bullet_json: "[]",
      action_json: "[]",
    });
    createInsightsRepository({ db }).saveInsight({
      sessionId,
      analysisRound: 1,
      payload: { summary: ["s"], actions: [], followUps: [], sections: [] },
    });

    expect(
      createAskRepository({ db }).getAllAiMessagesBySessionId(sessionId),
    ).toMatchObject([{ role: "user", content: "question" }]);
    expect(
      createSttRepository({ db }).getAllTranscriptsBySessionId(sessionId),
    ).toMatchObject([{ speaker: "Me", text: "words" }]);
    expect(
      createSummaryRepository({ db }).getSummaryBySessionId(sessionId),
    ).toMatchObject({ tldr: "short", text: "long" });
    expect(
      createInsightsRepository({ db }).getAllInsightsBySessionId(sessionId),
    ).toMatchObject([{ analysis_round: 1, payload: { summary: ["s"] } }]);
  });
});

describe("settings repository", () => {
  test("presets are the defaults plus the asking user's own", () => {
    const settings = createSettingsRepository({ db });
    db.prepare(
      "INSERT INTO prompt_presets (id, uid, title, prompt, is_default) VALUES ('b1', 'bob', 'Bob preset', 'x', 0)",
    ).run();

    expect(
      settings.getPresets({ userId: "ann" }).map((preset) => preset.title),
    ).not.toContain("Bob preset");
    expect(
      settings.getPresets({ userId: "bob" }).map((preset) => preset.title),
    ).toContain("Bob preset");
  });
});
