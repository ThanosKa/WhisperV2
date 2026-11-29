import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { z } from "zod";
import { createDesktop, type Desktop, type Target } from "./desktop";
import { createWebApp } from "../../../src/main/webStack/web-app";
import { logger } from "../../../src/main/logger/logger";

// The dashboard API at its seam: each route through a real request, on the real schema in
// SQLite `:memory:`, checked for its status and its JSON body.

let desktop: Desktop;
let api: Target;

beforeEach(async () => {
  desktop = createDesktop();
  const app = createWebApp({
    repositories: desktop.repositories,
    currentUserId: () => desktop.signedIn.id,
    currentCloudUser: () => desktop.signedIn.cloud,
    notifyPresetUpdate: (notice) => desktop.presetNotices.push(notice),
    log: logger,
    staticDir: null,
  });
  api = {
    request: async (path, init) => app.request(path, init),
    close: async () => undefined,
  };
});

afterEach(async () => {
  await api.close();
  desktop.close();
});

const json = (body: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const call = async (path: string, init?: RequestInit) => {
  const res = await api.request(path, init);
  const body: unknown = await res.json();
  return { status: res.status, body };
};

const Rows = z.array(z.looseObject({ id: z.string() }));
const idsOf = (body: unknown) => Rows.parse(body).map((row) => row.id);
const keysOf = (body: unknown) =>
  Object.keys(z.record(z.string(), z.unknown()).parse(body));
const PageSchema = z.object({
  items: z.unknown(),
  nextOffset: z.number().nullable(),
  total: z.number(),
});
const itemIdsOf = (body: unknown) => idsOf(PageSchema.parse(body).items);

const HOUR = 3600;
const T0 = 1_700_000_000;

/** Ann is signed in; Bob's rows sit in the same database. */
const seedTwoUsers = () => {
  desktop.signIn({ uid: "ann", name: "Ann" });
  desktop.repositories.user.findOrCreate({
    uid: "bob",
    displayName: "Bob",
    email: "bob@example.com",
  });
  desktop.seedSession({
    id: "m1",
    uid: "ann",
    type: "listen",
    title: "Planning sync",
    startedAt: T0,
    endedAt: T0 + HOUR,
  });
  desktop.seedSession({
    id: "q1",
    uid: "ann",
    type: "ask",
    title: "What is a plan?",
    startedAt: T0 + 2 * HOUR,
  });
  desktop.seedSession({
    id: "m2",
    uid: "ann",
    type: "listen",
    title: "Retro",
    startedAt: T0 + 3 * HOUR,
    endedAt: T0 + 3 * HOUR + 1800,
  });
  desktop.seedSession({
    id: "b1",
    uid: "bob",
    type: "listen",
    title: "Bob's planning",
    startedAt: T0 + 4 * HOUR,
    endedAt: T0 + 5 * HOUR,
  });
};

describe("auth", () => {
  test("status names the signed-in user", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    expect(await call("/api/auth/status")).toEqual({
      status: 200,
      body: { authenticated: true, user: { id: "ann", name: "Ann" } },
    });
  });

  test("status without a signed-in user is a 500", async () => {
    expect(await call("/api/auth/status")).toEqual({
      status: 500,
      body: { error: "Default user not initialized" },
    });
  });
});

describe("user", () => {
  test("profile is the local row", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    const { status, body } = await call("/api/user/profile");

    expect(status).toBe(200);
    expect(body).toMatchObject({
      uid: "ann",
      display_name: "Ann",
      email: "ann@example.com",
      auto_update_enabled: 1,
    });
    expect(body).not.toHaveProperty("plan");
  });

  test("profile adds the plan and quota from WhisperAPP", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });
    desktop.signedIn.cloud = {
      uid: "ann",
      plan: "pro",
      apiQuota: { daily: 100 },
    };

    expect((await call("/api/user/profile")).body).toMatchObject({
      uid: "ann",
      plan: "pro",
      apiQuota: { daily: 100 },
    });
  });

  test("profile without a signed-in user is 404 User not found", async () => {
    expect(await call("/api/user/profile")).toEqual({
      status: 404,
      body: {
        error: "User not found",
        details:
          "User profile not found in local database. Authentication may be required.",
      },
    });
  });

  test("profile update renames the user", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    expect(
      await call("/api/user/profile", json({ displayName: "Annie" }, "PUT")),
    ).toEqual({
      status: 200,
      body: { message: "Profile updated successfully" },
    });
    expect((await call("/api/user/profile")).body).toMatchObject({
      display_name: "Annie",
    });
  });

  test("profile update without a display name is a 500", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    expect(
      await call("/api/user/profile", json({ name: "Annie" }, "PUT")),
    ).toEqual({ status: 500, body: { error: "Failed to update profile" } });
  });

  test("find-or-create stores the user and returns the row", async () => {
    const { status, body } = await call(
      "/api/user/find-or-create",
      json({ uid: "carl", displayName: "Carl", email: "carl@example.com" }),
    );

    expect(status).toBe(200);
    expect(body).toMatchObject({
      uid: "carl",
      display_name: "Carl",
      email: "carl@example.com",
    });
    expect(desktop.repositories.user.getById({ userId: "carl" })).toMatchObject(
      { display_name: "Carl" },
    );
  });

  test("find-or-create without a uid is a 400", async () => {
    expect(
      await call("/api/user/find-or-create", json({ displayName: "Carl" })),
    ).toEqual({
      status: 400,
      body: { error: "User data with uid is required" },
    });
  });

  test("find-or-create with a uid that is not a string is a 500", async () => {
    const { status, body } = await call(
      "/api/user/find-or-create",
      json({ uid: 42 }),
    );

    expect(status).toBe(500);
    expect(body).toMatchObject({ error: "Failed to find or create user" });
  });

  test("delete removes the account and its sessions", async () => {
    seedTwoUsers();

    expect(await call("/api/user/profile", { method: "DELETE" })).toEqual({
      status: 200,
      body: { message: "User account and all data deleted successfully." },
    });
    expect((await call("/api/user/profile")).status).toBe(404);
    expect(idsOf((await call("/api/conversations")).body)).toEqual([]);
    expect(desktop.repositories.session.getById("b1")).toBeDefined();
  });

  test("batch returns profile, presets and sessions", async () => {
    seedTwoUsers();

    const { status, body } = await call("/api/user/batch");

    expect(status).toBe(200);
    expect(keysOf(body)).toEqual(["profile", "presets", "sessions"]);
    expect(body).toMatchObject({ profile: { uid: "ann" } });
    const { sessions, presets } = z
      .object({ sessions: z.unknown(), presets: z.array(z.unknown()) })
      .parse(body);
    expect(idsOf(sessions)).toEqual(["m2", "q1", "m1"]);
    expect(presets).toHaveLength(5);
  });

  test("batch returns only the parts asked for", async () => {
    seedTwoUsers();

    const { body } = await call("/api/user/batch?include=sessions,%20profile");

    expect(keysOf(body)).toEqual(["profile", "sessions"]);
  });
});

describe("conversations", () => {
  test("list is the signed-in user’s sessions, newest first", async () => {
    seedTwoUsers();

    const { status, body } = await call("/api/conversations");

    expect(status).toBe(200);
    expect(idsOf(body)).toEqual(["m2", "q1", "m1"]);
    expect(z.array(z.unknown()).parse(body)[0]).toEqual({
      id: "m2",
      uid: "ann",
      title: "Retro",
      session_type: "listen",
      started_at: T0 + 3 * HOUR,
      ended_at: T0 + 3 * HOUR + 1800,
      sync_state: "clean",
      updated_at: T0 + 3 * HOUR,
    });
  });

  test("the X-User-ID header does not change whose sessions come back", async () => {
    seedTwoUsers();

    expect(
      idsOf(
        (await call("/api/conversations", { headers: { "X-User-ID": "bob" } }))
          .body,
      ),
    ).toEqual(["m2", "q1", "m1"]);
  });

  test("meetings are the listen sessions, paged with nextOffset", async () => {
    seedTwoUsers();

    const first = await call("/api/conversations/meetings?limit=1");
    const second = await call("/api/conversations/meetings?limit=1&offset=1");

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ nextOffset: 1, total: 2 });
    expect(itemIdsOf(first.body)).toEqual(["m2"]);
    expect(second.body).toMatchObject({ nextOffset: null, total: 2 });
    expect(itemIdsOf(second.body)).toEqual(["m1"]);
  });

  test("paging clamps limit to 1-50 and offset to 0 or more", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });
    for (let i = 0; i < 60; i++) {
      desktop.seedSession({
        id: `m${i}`,
        uid: "ann",
        type: "listen",
        title: `Meeting ${i}`,
        startedAt: T0 + i,
      });
    }

    const pageSize = async (query: string) => {
      const body = PageSchema.parse(
        (await call(`/api/conversations/meetings${query}`)).body,
      );
      return [idsOf(body.items).length, body.nextOffset];
    };

    expect(await pageSize("")).toEqual([10, 10]);
    expect(await pageSize("?limit=500")).toEqual([50, 50]);
    expect(await pageSize("?limit=0")).toEqual([1, 1]);
    expect(await pageSize("?offset=-5&limit=2")).toEqual([2, 2]);
    expect(await pageSize("?offset=55")).toEqual([5, null]);
  });

  test("questions are the ask sessions, paged", async () => {
    seedTwoUsers();

    const { status, body } = await call("/api/conversations/questions");

    expect(status).toBe(200);
    expect(body).toMatchObject({ nextOffset: null, total: 1 });
    expect(itemIdsOf(body)).toEqual(["q1"]);
  });

  test("create makes an ask session with the title", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    const { status, body } = await call(
      "/api/conversations",
      json({ title: "New chat" }),
    );

    expect(status).toBe(201);
    expect(body).toEqual({
      id: expect.any(String),
      message: "Session created successfully",
    });
    const [session] = desktop.repositories.session.getAllByUserId({
      userId: "ann",
    });
    expect(session).toMatchObject({
      id: z.object({ id: z.string() }).parse(body).id,
      title: "New chat",
      session_type: "ask",
    });
  });

  test("create without a signed-in user answers a null id", async () => {
    expect(await call("/api/conversations", json({}))).toEqual({
      status: 201,
      body: { id: null, message: "Session created successfully" },
    });
  });

  test("create with a title that is not a string is a 500", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    expect(await call("/api/conversations", json({ title: 7 }))).toEqual({
      status: 500,
      body: { error: "Failed to create session" },
    });
  });

  test("rename changes the title of an own session", async () => {
    seedTwoUsers();

    expect(
      await call("/api/conversations/m1", json({ title: "Kickoff" }, "PUT")),
    ).toEqual({ status: 200, body: { changes: 1 } });
    expect(desktop.repositories.session.getById("m1")?.title).toBe("Kickoff");
  });

  test("rename without a title is a 400", async () => {
    seedTwoUsers();

    expect(
      await call("/api/conversations/m1", json({ title: "" }, "PUT")),
    ).toEqual({ status: 400, body: { error: "title is required" } });
    expect(await call("/api/conversations/m1", json({}, "PUT"))).toEqual({
      status: 400,
      body: { error: "title is required" },
    });
  });

  test("rename of another user's session changes nothing and says Unauthorized", async () => {
    seedTwoUsers();

    expect(
      await call("/api/conversations/b1", json({ title: "Mine now" }, "PUT")),
    ).toEqual({
      status: 200,
      body: { success: false, error: "Unauthorized" },
    });
    expect(desktop.repositories.session.getById("b1")?.title).toBe(
      "Bob's planning",
    );
  });

  test("delete removes an own session", async () => {
    seedTwoUsers();

    expect(await call("/api/conversations/m1", { method: "DELETE" })).toEqual({
      status: 200,
      body: { message: "Session deleted successfully" },
    });
    expect(desktop.repositories.session.getById("m1")).toBeUndefined();
  });

  test("delete of another user's session keeps it", async () => {
    seedTwoUsers();

    expect(await call("/api/conversations/b1", { method: "DELETE" })).toEqual({
      status: 200,
      body: { message: "Session deleted successfully" },
    });
    expect(desktop.repositories.session.getById("b1")).toBeDefined();
  });

  test("stats add up the meeting time and the questions asked", async () => {
    seedTwoUsers();
    const ask = desktop.repositories.ask;
    ask.addAiMessage({
      sessionId: desktop.repositories.session.getById("q1")?.id ?? null,
      role: "user",
      content: "one",
    });
    ask.addAiMessage({
      sessionId: desktop.repositories.session.getById("q1")?.id ?? null,
      role: "assistant",
      content: "answer",
    });
    ask.addAiMessage({
      sessionId: desktop.repositories.session.getById("m1")?.id ?? null,
      role: "user",
      content: "two",
    });

    expect(await call("/api/conversations/stats")).toEqual({
      status: 200,
      body: { totalMeetingSeconds: HOUR + 1800, totalQuestions: 2 },
    });
  });

  test("search matches titles, ignoring case", async () => {
    seedTwoUsers();

    expect(
      idsOf((await call("/api/conversations/search?q=PLAN")).body),
    ).toEqual(["q1", "m1"]);
    expect(await call("/api/conversations/search?q=%20")).toEqual({
      status: 200,
      body: [],
    });
    expect(await call("/api/conversations/search")).toEqual({
      status: 200,
      body: [],
    });
  });

  describe("search page", () => {
    const page = async (query: string) => {
      const { status, body } = await call(
        `/api/conversations/search/page${query}`,
      );
      const { items, ...rest } = PageSchema.parse(body);
      return { status, ids: idsOf(items), ...rest };
    };

    beforeEach(async () => {
      seedTwoUsers();
      const m2 = desktop.repositories.session.getById("m2");
      if (!m2) throw new Error("m2 was not seeded");
      await desktop.repositories.summary.saveSummary({
        sessionId: m2.id,
        tldr: "We agreed on the PLAN",
        text: "Long notes",
        bullet_json: "[]",
        action_json: "[]",
      });
    });

    test("title scope without a query is empty", async () => {
      expect(await page("")).toEqual({
        status: 200,
        ids: [],
        nextOffset: null,
        total: 0,
      });
    });

    test("title scope matches titles", async () => {
      expect(await page("?q=plan&limit=1")).toEqual({
        status: 200,
        ids: ["q1"],
        nextOffset: 1,
        total: 2,
      });
    });

    test("summary scope matches the meetings’ summaries", async () => {
      expect(await page("?scope=summary&q=plan")).toEqual({
        status: 200,
        ids: ["m2"],
        nextOffset: null,
        total: 1,
      });
    });

    test("summary scope without a query lists the meetings", async () => {
      expect(await page("?scope=SUMMARY")).toEqual({
        status: 200,
        ids: ["m2", "m1"],
        nextOffset: null,
        total: 2,
      });
    });

    test("all scope matches titles or summaries", async () => {
      expect(await page("?scope=all&q=plan")).toEqual({
        status: 200,
        ids: ["m2", "q1", "m1"],
        nextOffset: null,
        total: 3,
      });
      expect(await page("?scope=all&q=retro")).toEqual({
        status: 200,
        ids: ["m2"],
        nextOffset: null,
        total: 1,
      });
    });

    test("all scope without a query lists every session", async () => {
      expect(await page("?scope=all&offset=1")).toEqual({
        status: 200,
        ids: ["q1", "m1"],
        nextOffset: null,
        total: 3,
      });
    });
  });

  test("details hold the session, transcripts, messages and summary", async () => {
    seedTwoUsers();
    const m1 = desktop.repositories.session.getById("m1");
    if (!m1) throw new Error("m1 was not seeded");
    desktop.repositories.stt.addTranscript({
      sessionId: m1.id,
      speaker: "Me",
      text: "Hello",
    });
    desktop.repositories.ask.addAiMessage({
      sessionId: m1.id,
      role: "user",
      content: "Why?",
    });

    const { status, body } = await call("/api/conversations/m1");

    expect(status).toBe(200);
    expect(body).toMatchObject({
      session: { id: "m1", title: "Planning sync" },
      transcripts: [{ speaker: "Me", text: "Hello" }],
      ai_messages: [{ role: "user", content: "Why?" }],
      summary: null,
      insights: null,
    });
  });

  test("details of an active meeting hold its insights", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });
    desktop.seedSession({
      id: "live",
      uid: "ann",
      type: "listen",
      title: "Live",
      startedAt: T0,
    });
    const live = desktop.repositories.session.getById("live");
    if (!live) throw new Error("live was not seeded");
    desktop.repositories.summary.saveInsight({
      sessionId: live.id,
      analysisRound: 1,
      payload: { summary: ["point"], actions: [], followUps: [], sections: [] },
    });

    const { body } = await call("/api/conversations/live");

    expect(body).toMatchObject({
      insights: [{ analysis_round: 1, payload: { summary: ["point"] } }],
    });
  });

  test("details of another user's or a missing session are 404", async () => {
    seedTwoUsers();

    expect(await call("/api/conversations/b1")).toEqual({
      status: 404,
      body: { error: "Session not found" },
    });
    expect(await call("/api/conversations/nope")).toEqual({
      status: 404,
      body: { error: "Session not found" },
    });
  });
});

describe("presets", () => {
  test("list holds the default presets", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    const { status, body } = await call("/api/presets");

    expect(status).toBe(200);
    expect(idsOf(body)).toEqual([
      "customer-support",
      "meetings",
      "recruiting",
      "sales",
      "school",
    ]);
  });

  test("update stores the user's append text and tells the windows", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    expect(
      await call(
        "/api/presets/sales",
        json({ append_text: "Be brief" }, "PUT"),
      ),
    ).toEqual({
      status: 200,
      body: { message: "Preset updated successfully" },
    });
    const presets = z
      .array(z.looseObject({ id: z.string(), append_text: z.string() }))
      .parse((await call("/api/presets")).body);
    expect(presets.find((p) => p.id === "sales")?.append_text).toBe("Be brief");
    expect(desktop.presetNotices).toEqual([
      { action: "updated", presetId: "sales", title: null },
    ]);
  });

  test("update of a missing preset is a 500", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    expect(
      await call("/api/presets/nope", json({ title: "x" }, "PUT")),
    ).toEqual({ status: 500, body: { error: "Failed to update preset" } });
    expect(desktop.presetNotices).toEqual([]);
  });
});
