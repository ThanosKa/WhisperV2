import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createDesktop, type Desktop } from "./desktop";
import { createWebApp } from "../../../src/main/webStack/web-app";
import { logger } from "../../../src/main/logger/logger";

// The paging and search inputs that are not numbers or known scopes: the answers backend_node gave
// (a `limit` that is not a number reads as no rows, an `offset` that is not a number as past the
// end, an unknown scope as the title search), pinned through real requests.

let desktop: Desktop;
let request: (path: string) => Promise<{ status: number; body: unknown }>;

const T0 = 1_700_000_000;

beforeEach(() => {
  desktop = createDesktop();
  const app = createWebApp({
    repositories: desktop.repositories,
    currentUserId: () => desktop.signedIn.id,
    currentCloudUser: () => desktop.signedIn.cloud,
    notifyPresetUpdate: () => undefined,
    log: logger,
    staticDir: null,
  });
  request = async (path) => {
    const res = await app.request(path);
    return { status: res.status, body: await res.json() };
  };
  desktop.signIn({ uid: "ann", name: "Ann" });
  desktop.seedSession({
    id: "m1",
    uid: "ann",
    type: "listen",
    title: "Planning sync",
    startedAt: T0,
  });
  desktop.seedSession({
    id: "m2",
    uid: "ann",
    type: "listen",
    title: "Retro",
    startedAt: T0 + 1,
  });
  desktop.seedSession({
    id: "q1",
    uid: "ann",
    type: "ask",
    title: "What is a plan?",
    startedAt: T0 + 2,
  });
});

afterEach(() => {
  desktop.close();
});

describe("paging input that is not a number", () => {
  test("a limit that is not a number answers no rows, with nextOffset at the offset", async () => {
    expect(await request("/api/conversations/meetings?limit=abc")).toEqual({
      status: 200,
      body: { items: [], nextOffset: 0, total: 2 },
    });
    expect(
      await request("/api/conversations/meetings?limit=abc&offset=1"),
    ).toEqual({ status: 200, body: { items: [], nextOffset: 1, total: 2 } });
  });

  test("an offset that is not a number answers no rows and no next page", async () => {
    expect(await request("/api/conversations/questions?offset=abc")).toEqual({
      status: 200,
      body: { items: [], nextOffset: null, total: 1 },
    });
  });

  test("a number followed by text reads as the number", async () => {
    const { body } = await request("/api/conversations/meetings?limit=1xyz");
    expect(body).toMatchObject({ nextOffset: 1, total: 2 });
  });
});

describe("search page scope", () => {
  test("an unknown scope searches titles, as the default does", async () => {
    const unknown = await request(
      "/api/conversations/search/page?q=plan&scope=everything",
    );
    const title = await request("/api/conversations/search/page?q=plan");
    expect(unknown).toEqual(title);
    expect(unknown.body).toMatchObject({ total: 2 });
  });

  test("scope ignores case and spaces", async () => {
    expect(
      await request("/api/conversations/search/page?scope=%20ALL%20"),
    ).toMatchObject({ body: { total: 3 } });
  });
});
