import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { createDashboardApp } from "@/main/dashboard/dashboard-app";
import { createCurrentUserData } from "@/main/dashboard/current-user-data";
import type { DashboardData } from "@/main/dashboard/dashboard-data";
import { logger } from "@/main/logger/logger";
import { PERSONALIZATION_LIMIT } from "@/shared/preset";
import { DEFAULT_PRESETS } from "@/main/presets/default-presets";
import { DASHBOARDS, type DashboardDriver } from "./dashboards";
import { createDesktop, type Desktop } from "./sqlite-desktop";

type PresetNotice = { action: string; presetId: string; title?: string | null };

const appOver = ({
  data,
  presetNotices,
}: {
  data: DashboardData;
  presetNotices: PresetNotice[];
}) => {
  const app = createDashboardApp({
    data,
    notifyPresetUpdate: (notice) => presetNotices.push(notice),
    log: logger,
    staticDir: null,
  });
  return async (path: string, init?: RequestInit) => {
    const res = await app.request(path, init);
    const body: unknown = await res.json();
    return { status: res.status, body };
  };
};

const json = (body: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const Rows = z.array(z.looseObject({ id: z.string() }));
const PresetSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  prompt: z.string(),
  append_text: z.string(),
});
const idsOf = (body: unknown) => Rows.parse(body).map((row) => row.id);
const PageSchema = z.object({
  items: z.unknown(),
  nextOffset: z.number().nullable(),
  total: z.number(),
});
const itemIdsOf = (body: unknown) => idsOf(PageSchema.parse(body).items);

const HOUR = 3600;
const T0 = 1_700_000_000;

describe.each(DASHBOARDS)(
  "routes on the $name dashboard data",
  ({ create }) => {
    let desktop: DashboardDriver;
    let call: ReturnType<typeof appOver>;
    let presetNotices: PresetNotice[];

    beforeEach(() => {
      desktop = create();
      presetNotices = [];
      call = appOver({ data: desktop.data, presetNotices });
    });

    afterEach(() => {
      desktop.close();
    });

    const seedTwoUsers = () => {
      desktop.signIn({ uid: "bob", name: "Bob" });
      desktop.signIn({ uid: "ann", name: "Ann" });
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

    describe("me", () => {
      test("S11, J14: signed out is a normal answer", async () => {
        expect(await call("/api/me")).toEqual({
          status: 200,
          body: { kind: "signedOut" },
        });
      });

      test("signed in names the user and nothing else", async () => {
        desktop.signIn({ uid: "ann", name: "Ann" });

        expect(await call("/api/me")).toEqual({
          status: 200,
          body: {
            kind: "signedIn",
            user: {
              uid: "ann",
              display_name: "Ann",
              email: "ann@example.com",
              plan: null,
            },
          },
        });
      });

      test("signed in carries the plan WhisperAPP gave at sign-in", async () => {
        desktop.signIn({ uid: "ann", name: "Ann", plan: "pro" });

        expect(await call("/api/me")).toMatchObject({
          body: { user: { uid: "ann", plan: "pro" } },
        });
      });
    });

    describe("conversations", () => {
      test("a session row is the signed-in user’s, newest first", async () => {
        seedTwoUsers();

        const { status, body } = await call(
          "/api/conversations/search?scope=all",
        );

        expect(status).toBe(200);
        const { items } = PageSchema.parse(body);
        expect(idsOf(items)).toEqual(["m2", "q1", "m1"]);
        expect(z.array(z.unknown()).parse(items)[0]).toEqual({
          id: "m2",
          uid: "ann",
          title: "Retro",
          session_type: "listen",
          started_at: T0 + 3 * HOUR,
          ended_at: T0 + 3 * HOUR + 1800,
          updated_at: T0 + 3 * HOUR,
        });
      });

      test("the X-User-ID header does not change whose sessions come back", async () => {
        seedTwoUsers();

        expect(
          itemIdsOf(
            (
              await call("/api/conversations/meetings", {
                headers: { "X-User-ID": "bob" },
              })
            ).body,
          ),
        ).toEqual(["m2", "m1"]);
      });

      test("meetings are the listen sessions, paged with nextOffset", async () => {
        seedTwoUsers();

        const first = await call("/api/conversations/meetings?limit=1");
        const second = await call(
          "/api/conversations/meetings?limit=1&offset=1",
        );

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

      test("rename changes the title of an own session", async () => {
        seedTwoUsers();

        expect(
          await call(
            "/api/conversations/m1",
            json({ title: "Kickoff" }, "PUT"),
          ),
        ).toEqual({ status: 200, body: { changes: 1 } });
        expect((await call("/api/conversations/m1")).body).toMatchObject({
          session: { title: "Kickoff" },
        });
      });

      test.each([{ title: "" }, { title: "   " }, {}])(
        "rename to %j is a 400 that asks for a title and keeps the old one",
        async (body) => {
          seedTwoUsers();

          expect(
            await call("/api/conversations/m1", json(body, "PUT")),
          ).toEqual({ status: 400, body: { error: "Enter a title" } });
          expect((await call("/api/conversations/m1")).body).toMatchObject({
            session: { title: "Planning sync" },
          });
        },
      );

      test("rename past 200 characters is a 400 that names the limit", async () => {
        seedTwoUsers();

        expect(
          await call(
            "/api/conversations/m1",
            json({ title: "a".repeat(201) }, "PUT"),
          ),
        ).toEqual({
          status: 400,
          body: { error: "Keep the title to 200 characters or fewer" },
        });
        expect(
          await call(
            "/api/conversations/m1",
            json({ title: "a".repeat(200) }, "PUT"),
          ),
        ).toEqual({ status: 200, body: { changes: 1 } });
      });

      test("rename saves the title without the spaces around it", async () => {
        seedTwoUsers();

        await call(
          "/api/conversations/m1",
          json({ title: "  Kickoff  " }, "PUT"),
        );

        expect((await call("/api/conversations/m1")).body).toMatchObject({
          session: { title: "Kickoff" },
        });
      });

      test("S5: rename of another user's session is a 404 and changes nothing", async () => {
        seedTwoUsers();

        expect(
          await call(
            "/api/conversations/b1",
            json({ title: "Mine now" }, "PUT"),
          ),
        ).toEqual({ status: 404, body: { error: "Session not found" } });
        desktop.signIn({ uid: "bob", name: "Bob" });
        expect((await call("/api/conversations/b1")).body).toMatchObject({
          session: { title: "Bob's planning" },
        });
      });

      test("delete removes an own session", async () => {
        seedTwoUsers();

        expect(
          await call("/api/conversations/m1", { method: "DELETE" }),
        ).toEqual({
          status: 200,
          body: { message: "Session deleted successfully" },
        });
        expect((await call("/api/conversations/m1")).status).toBe(404);
      });

      test("Y11: delete of another user's session is a 404 and keeps it", async () => {
        seedTwoUsers();

        expect(
          await call("/api/conversations/b1", { method: "DELETE" }),
        ).toEqual({ status: 404, body: { error: "Session not found" } });
        desktop.signIn({ uid: "bob", name: "Bob" });
        expect((await call("/api/conversations/b1")).status).toBe(200);
      });

      test("Y11: delete of a missing session is a 404 and deletes nothing", async () => {
        seedTwoUsers();

        expect(
          await call("/api/conversations/nope", { method: "DELETE" }),
        ).toEqual({ status: 404, body: { error: "Session not found" } });
        expect(
          itemIdsOf((await call("/api/conversations/meetings")).body),
        ).toEqual(["m2", "m1"]);
      });

      test("characterization: delete of a missing session deletes nothing", async () => {
        seedTwoUsers();

        await call("/api/conversations/nope", { method: "DELETE" });

        expect(
          itemIdsOf((await call("/api/conversations/meetings")).body),
        ).toEqual(["m2", "m1"]);
      });

      test("characterization: signed out, rename and delete change nothing", async () => {
        seedTwoUsers();
        desktop.signOut();

        await call("/api/conversations/m1", json({ title: "Kickoff" }, "PUT"));
        await call("/api/conversations/m1", { method: "DELETE" });

        desktop.signIn({ uid: "ann", name: "Ann" });
        expect((await call("/api/conversations/m1")).body).toMatchObject({
          session: { title: "Planning sync" },
        });
      });

      test("stats add up the meeting time and the questions asked", async () => {
        seedTwoUsers();
        desktop.addAiMessage({ sessionId: "q1", role: "user", content: "one" });
        desktop.addAiMessage({
          sessionId: "q1",
          role: "assistant",
          content: "answer",
        });
        desktop.addAiMessage({ sessionId: "m1", role: "user", content: "two" });

        expect(await call("/api/conversations/stats")).toEqual({
          status: 200,
          body: { totalMeetingSeconds: HOUR + 1800, totalQuestions: 2 },
        });
      });

      test("stats leave out another user's questions", async () => {
        seedTwoUsers();
        desktop.addAiMessage({
          sessionId: "q1",
          role: "user",
          content: "mine",
        });
        desktop.addAiMessage({ sessionId: "b1", role: "user", content: "bob" });

        expect((await call("/api/conversations/stats")).body).toEqual({
          totalMeetingSeconds: HOUR + 1800,
          totalQuestions: 1,
        });
      });

      describe("a meeting the app left open", () => {
        const NOW = T0 + 400 * 24 * HOUR;

        beforeEach(() => {
          vi.useFakeTimers({ toFake: ["Date"] });
          vi.setSystemTime(NOW * 1000);
          desktop.signIn({ uid: "ann", name: "Ann" });
          desktop.seedSession({
            id: "left",
            uid: "ann",
            type: "listen",
            title: "Left open",
            startedAt: T0,
          });
          desktop.addTranscript({
            sessionId: "left",
            speaker: "Me",
            text: "first",
            at: T0 + 60,
          });
          desktop.addTranscript({
            sessionId: "left",
            speaker: "Them",
            text: "last",
            at: T0 + 1800,
          });
        });

        afterEach(() => {
          vi.useRealTimers();
        });

        test("adds its length up to its last line to the total, not the time until now", async () => {
          expect((await call("/api/conversations/stats")).body).toEqual({
            totalMeetingSeconds: 1800,
            totalQuestions: 0,
          });
        });

        test("with no line said, adds no time", async () => {
          desktop.seedSession({
            id: "silent",
            uid: "ann",
            type: "listen",
            title: "Silent",
            startedAt: T0 + HOUR,
          });

          expect((await call("/api/conversations/stats")).body).toMatchObject({
            totalMeetingSeconds: 1800,
          });
        });

        test("while the meeting recording now counts up to now", async () => {
          desktop.seedSession({
            id: "live",
            uid: "ann",
            type: "listen",
            title: "Live",
            startedAt: NOW - 600,
          });
          desktop.setLive("live");

          expect((await call("/api/conversations/stats")).body).toMatchObject({
            totalMeetingSeconds: 1800 + 600,
          });
        });

        test("is listed and shown as ended at its last line, with no live insights", async () => {
          desktop.saveInsight({
            sessionId: "left",
            analysisRound: 1,
            payload: {
              summary: ["old"],
              actions: [],
              followUps: [],
              sections: [],
            },
          });

          expect(
            PageSchema.parse((await call("/api/conversations/meetings")).body)
              .items,
          ).toEqual([
            expect.objectContaining({ id: "left", ended_at: T0 + 1800 }),
          ]);
          expect((await call("/api/conversations/left")).body).toMatchObject({
            session: { ended_at: T0 + 1800 },
            insights: null,
          });
        });
      });

      describe("search page", () => {
        const page = async (query: string) => {
          const { status, body } = await call(
            `/api/conversations/search${query}`,
          );
          const { items, ...rest } = PageSchema.parse(body);
          return { status, ids: idsOf(items), ...rest };
        };

        beforeEach(async () => {
          seedTwoUsers();
          desktop.saveSummary({
            sessionId: "m2",
            tldr: "We agreed on the PLAN",
            text: "Long notes",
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

        test("all scope searches only the signed-in user's meeting summaries", async () => {
          for (const sessionId of ["m1", "q1", "b1"]) {
            desktop.saveSummary({ sessionId, tldr: "zebra", text: "notes" });
          }

          expect((await page("?scope=all&q=zebra")).ids).toEqual(["m1"]);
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
        desktop.addTranscript({
          sessionId: "m1",
          speaker: "Me",
          text: "Hello",
        });
        desktop.addAiMessage({
          sessionId: "m1",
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

      test("details of the meeting recording now hold its insights", async () => {
        desktop.signIn({ uid: "ann", name: "Ann" });
        desktop.seedSession({
          id: "live",
          uid: "ann",
          type: "listen",
          title: "Live",
          startedAt: T0,
        });
        desktop.setLive("live");
        desktop.saveInsight({
          sessionId: "live",
          analysisRound: 1,
          payload: {
            summary: ["point"],
            actions: [],
            followUps: [],
            sections: [],
          },
        });

        const { body } = await call("/api/conversations/live");

        expect(body).toMatchObject({
          insights: [{ analysis_round: 1, payload: { summary: ["point"] } }],
        });
      });

      test("Y14: details give the summary's key points and action items as lists", async () => {
        seedTwoUsers();
        desktop.saveSummary({
          sessionId: "m1",
          tldr: "Agreed",
          text: "Full",
          bulletJson: JSON.stringify(["Ship Friday"]),
          actionJson: JSON.stringify(["Write the post"]),
        });

        const { body } = await call("/api/conversations/m1");

        expect(z.object({ summary: z.unknown() }).parse(body).summary).toEqual(
          expect.objectContaining({
            tldr: "Agreed",
            key_points: ["Ship Friday"],
            action_items: ["Write the post"],
          }),
        );
        expect(body).not.toHaveProperty("summary.bullet_json");
      });

      test.each(["not json", JSON.stringify([{ topic: "x" }]), '"one"'])(
        "S6: a summary list stored as %s comes back empty, the rest intact",
        async (broken) => {
          seedTwoUsers();
          desktop.saveSummary({
            sessionId: "m1",
            tldr: "Agreed",
            text: "Full",
            bulletJson: broken,
            actionJson: JSON.stringify(["Write the post"]),
          });

          const { status, body } = await call("/api/conversations/m1");

          expect(status).toBe(200);
          expect(body).toMatchObject({
            summary: {
              tldr: "Agreed",
              key_points: [],
              action_items: ["Write the post"],
            },
          });
        },
      );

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
            "/api/presets/meetings",
            json({ append_text: "Be brief" }, "PUT"),
          ),
        ).toEqual({
          status: 200,
          body: { message: "Preset updated successfully" },
        });
        const presets = z
          .array(z.looseObject({ id: z.string(), append_text: z.string() }))
          .parse((await call("/api/presets")).body);
        expect(presets.find((p) => p.id === "meetings")?.append_text).toBe(
          "Be brief",
        );
        expect(presetNotices).toEqual([
          { action: "updated", presetId: "meetings", title: null },
        ]);
      });

      test("update refuses a Personalization over the limit and saves one at it", async () => {
        desktop.signIn({ uid: "ann", name: "Ann" });

        const over = await call(
          "/api/presets/meetings",
          json({ append_text: "a".repeat(PERSONALIZATION_LIMIT + 1) }, "PUT"),
        );
        const at = await call(
          "/api/presets/meetings",
          json({ append_text: "a".repeat(PERSONALIZATION_LIMIT) }, "PUT"),
        );

        expect(over.status).toBe(400);
        expect(at.status).toBe(200);
        expect(presetNotices).toHaveLength(1);
      });

      test("update with a title that is not a string is a 400", async () => {
        desktop.signIn({ uid: "ann", name: "Ann" });

        const { status } = await call(
          "/api/presets/meetings",
          json({ title: 7 }, "PUT"),
        );

        expect(status).toBe(400);
        expect(presetNotices).toEqual([]);
      });

      test("update of a missing preset is a 404", async () => {
        desktop.signIn({ uid: "ann", name: "Ann" });

        expect(
          await call("/api/presets/nope", json({ title: "x" }, "PUT")),
        ).toEqual({ status: 404, body: { error: "Preset not found" } });
        expect(presetNotices).toEqual([]);
      });
    });

    describe("pins from the old fake", () => {
      test("R6: a meeting with no start adds no time", async () => {
        desktop.signIn({ uid: "ann", name: "Ann" });
        desktop.seedSession({
          id: "n1",
          uid: "ann",
          type: "listen",
          title: "No start",
          startedAt: null,
          endedAt: T0,
        });
        expect((await call("/api/conversations/stats")).body).toEqual({
          totalMeetingSeconds: 0,
          totalQuestions: 0,
        });
      });

      test("M1 M2: signed out, lists are empty, details are 404 and presets are the defaults", async () => {
        seedTwoUsers();
        desktop.signOut();
        expect(
          itemIdsOf((await call("/api/conversations/meetings")).body),
        ).toEqual([]);
        expect(
          itemIdsOf((await call("/api/conversations/search?scope=all")).body),
        ).toEqual([]);
        expect((await call("/api/conversations/m1")).status).toBe(404);
        expect(idsOf((await call("/api/presets")).body)).toContain("meetings");
      });

      test("M6: rename of a missing session is a 404", async () => {
        seedTwoUsers();
        expect(
          await call("/api/conversations/nope", json({ title: "x" }, "PUT")),
        ).toEqual({ status: 404, body: { error: "Session not found" } });
      });

      test("M11: a default preset's prompt cannot change", async () => {
        desktop.signIn({ uid: "ann", name: "Ann" });
        expect(
          (await call("/api/presets/meetings", json({ prompt: "new" }, "PUT")))
            .status,
        ).toBe(500);
        expect(presetNotices).toEqual([]);
      });

      test("M13: presets are the 5 defaults in DEFAULT_PRESETS order, with this user's append text and not another user's", async () => {
        desktop.signIn({ uid: "bob", name: "Bob" });
        await call(
          "/api/presets/sales",
          json({ append_text: "Bob note" }, "PUT"),
        );
        desktop.signIn({ uid: "ann", name: "Ann" });
        await call(
          "/api/presets/meetings",
          json({ append_text: "Ann note" }, "PUT"),
        );

        const appendTextsOf = async () =>
          z
            .array(PresetSchema)
            .parse((await call("/api/presets")).body)
            .map((p) => [p.id, p.append_text]);
        const withAppend = (presetId: string, text: string) =>
          DEFAULT_PRESETS.map((p) => [p.id, p.id === presetId ? text : ""]);

        expect(await appendTextsOf()).toEqual(
          withAppend("meetings", "Ann note"),
        );
        desktop.signIn({ uid: "bob", name: "Bob" });
        expect(await appendTextsOf()).toEqual(withAppend("sales", "Bob note"));
        desktop.signOut();
        expect(await appendTextsOf()).toEqual(withAppend("none", ""));
      });
    });
  },
);

describe("routes on SQLite only", () => {
  let desktop: Desktop;
  let call: ReturnType<typeof appOver>;

  beforeEach(() => {
    desktop = createDesktop();
    call = appOver({
      data: createCurrentUserData({
        repositories: desktop.repositories,
        currentUser: desktop.currentUser,
        liveSessionId: () => null,
        log: logger,
      }),
      presetNotices: [],
    });
  });

  afterEach(() => {
    desktop.close();
  });

  test("me names the plan from WhisperAPP", async () => {
    desktop.signIn({
      uid: "ann",
      name: "Ann",
      plan: "pro",
    });

    expect((await call("/api/me")).body).toEqual({
      kind: "signedIn",
      user: {
        uid: "ann",
        display_name: "Ann",
        email: "ann@example.com",
        plan: "pro",
      },
    });
  });

  test("Y11: only another user's session is logged as blocked, not a missing one", async () => {
    const warn = vi.spyOn(logger, "warn");
    desktop.signIn({ uid: "bob", name: "Bob" });
    desktop.seedSession({
      id: "b1",
      uid: "bob",
      type: "listen",
      title: "Bob's",
      startedAt: T0,
    });
    desktop.signIn({ uid: "ann", name: "Ann" });
    const blocked = () =>
      warn.mock.calls.filter(
        (args) => args[1] === "Session access by another user blocked",
      ).length;

    await call("/api/conversations/nope", { method: "DELETE" });
    expect(blocked()).toBe(0);
    await call("/api/conversations/b1", { method: "DELETE" });
    expect(blocked()).toBe(1);
  });

  test("a blocked access logs short user ids", async () => {
    const warn = vi.spyOn(logger, "warn");
    desktop.signIn({ uid: "bob-0123456789", name: "Bob" });
    desktop.seedSession({
      id: "b1",
      uid: "bob-0123456789",
      type: "listen",
      title: "Bob's",
      startedAt: T0,
    });
    desktop.signIn({ uid: "ann-0123456789", name: "Ann" });

    await call("/api/conversations/b1", { method: "DELETE" });

    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).not.toContain("bob-0123456789");
    expect(logged).not.toContain("ann-0123456789");
    expect(logged).toContain("bob-0123...");
  });

  describe("a failed read is an error, not an empty account", () => {
    beforeEach(() => {
      desktop.signIn({ uid: "ann", name: "Ann" });
      desktop.seedSession({
        id: "m1",
        uid: "ann",
        type: "listen",
        title: "Planning",
        startedAt: T0,
      });
    });

    test("stats fail when the questions cannot be read", async () => {
      desktop.breakTable("ai_messages");

      expect((await call("/api/conversations/stats")).status).toBe(500);
    });

    test("summary search fails when the summaries cannot be read", async () => {
      desktop.breakTable("summaries");

      expect(
        (await call("/api/conversations/search?scope=all&q=plan")).status,
      ).toBe(500);
    });
  });
});
