import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import { createSessionRepository } from "@/main/db/repositories/session";
import { createPresetRepository } from "@/main/db/repositories/preset";
import { createRepositories } from "@/main/db/create-repositories";

let db: Database.Database;

beforeEach(() => {
  db = openDatabase({ path: ":memory:" });
});

afterEach(() => {
  db.close();
});

describe("session repository", () => {
  test("a user only gets their own sessions back", () => {
    const sessions = createSessionRepository({ db });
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

  test("deleting a session removes everything it recorded, insights included (B09)", () => {
    const { session, conversations } = createRepositories({ db });
    const sessionId = session.create({ userId: "ann", type: "listen" });
    if (!sessionId) throw new Error("no session");
    conversations.record.askTurn({ sessionId, role: "user", content: "hi" });
    conversations.record.transcript({
      sessionId,
      stream: "me",
      text: "hello",
    });
    conversations.record.insights({
      sessionId,
      analysisRound: 1,
      payload: {
        summary: ["what was said"],
        actions: [],
        followUps: [],
        sections: [],
      },
    });
    session.deleteWithRelatedData(sessionId);

    const left = conversations.of(sessionId);
    expect(session.getById(sessionId)).toBeUndefined();
    expect(left.askTurns()).toEqual([]);
    expect(left.transcripts()).toEqual([]);
    expect(left.insights()).toEqual([]);
  });
});

describe("preset repository", () => {
  const appendTextFor = ({
    id,
    userId,
  }: {
    id: string;
    userId: string | null;
  }) =>
    createPresetRepository({ db })
      .getPresets({ userId })
      .find((preset) => preset.id === id)?.append_text;

  test("append text on a default preset is stored per user, and clearing it removes it", () => {
    const presets = createPresetRepository({ db });

    presets.update({
      id: "sales",
      changes: { append_text: "Ann only" },
      userId: "ann",
    });
    expect(appendTextFor({ id: "sales", userId: "ann" })).toBe("Ann only");
    expect(appendTextFor({ id: "sales", userId: "bob" })).toBe("");

    presets.update({
      id: "sales",
      changes: { append_text: "" },
      userId: "ann",
    });
    expect(appendTextFor({ id: "sales", userId: "ann" })).toBe("");
  });

  test("update refuses an unknown preset, a changed prompt, and append text while signed out", () => {
    const presets = createPresetRepository({ db });
    const shipped = presets
      .getPresets({ userId: null })
      .find((preset) => preset.id === "sales")?.prompt;

    expect(() =>
      presets.update({ id: "nope", changes: {}, userId: "ann" }),
    ).toThrow("Preset not found");
    expect(() =>
      presets.update({ id: "sales", changes: { prompt: "x" }, userId: "ann" }),
    ).toThrow("Cannot modify prompt for default presets");
    expect(
      presets.update({
        id: "sales",
        changes: { prompt: shipped, append_text: "Be brief" },
        userId: "ann",
      }),
    ).toEqual({ changes: 1 });
    expect(() =>
      presets.update({
        id: "sales",
        changes: { append_text: "x" },
        userId: null,
      }),
    ).toThrow("Not signed in");
  });

  test("signed out, no one's append text is shown, the old default_user's included", () => {
    db.prepare(
      "INSERT INTO preset_append_overrides (preset_id, uid, append_text) VALUES ('meetings', 'default_user', 'Signed-out note.')",
    ).run();

    expect(appendTextFor({ id: "meetings", userId: null })).toBe("");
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
});
