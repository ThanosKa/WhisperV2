import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { z } from "zod";
import { createLogger } from "@/main/logger/logger";
import { createDashboardApp } from "@/main/dashboard/dashboard-app";
import { createCurrentUserData } from "@/main/dashboard/current-user-data";
import { serveOnFreePort } from "@/main/dashboard/serve-on-free-port";
import { createDesktop, type Desktop } from "./sqlite-desktop";

let desktop: Desktop;
let staticDir: string;
let logLines: string[];

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(staticDir, file)), { recursive: true });
  fs.writeFileSync(path.join(staticDir, file), text);
};

const buildApp = () => {
  const log = createLogger({
    level: "info",
    pretty: false,
    destination: { write: (line) => logLines.push(line) },
  });
  return createDashboardApp({
    data: createCurrentUserData({
      repositories: desktop.repositories,
      currentUser: desktop.currentUser,
      liveSessionId: () => null,
      log,
    }),
    notifyPresetUpdate: () => undefined,
    log,
    staticDir,
  });
};

beforeEach(() => {
  desktop = createDesktop();
  staticDir = fs.mkdtempSync(path.join(os.tmpdir(), "whisper-web-"));
  logLines = [];
  write("index.html", "<p>home</p>");
  write("settings/index.html", "<p>settings</p>");
  write("legacy.html", "<p>legacy</p>");
  write("_next/static/app.js", "console.log(1)");
});

afterEach(() => {
  desktop.close();
  fs.rmSync(staticDir, { recursive: true, force: true });
});

describe("the dashboard app", () => {
  test("serves the export’s pages and files", async () => {
    const app = buildApp();

    const home = await app.request("/");
    expect(home.status).toBe(200);
    expect(home.headers.get("content-type")).toMatch(/text\/html/);
    expect(await home.text()).toBe("<p>home</p>");
    expect(await (await app.request("/settings/")).text()).toBe(
      "<p>settings</p>",
    );
    expect(await (await app.request("/legacy")).text()).toBe("<p>legacy</p>");
    expect(await (await app.request("/_next/static/app.js")).text()).toBe(
      "console.log(1)",
    );
  });

  test("redirects a page folder to its trailing-slash URL", async () => {
    const res = await buildApp().request("/settings?tab=1");

    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/settings/?tab=1");
  });

  test("answers 404 for a missing file", async () => {
    expect((await buildApp().request("/nope.js")).status).toBe(404);
  });

  test("serves the API beside the pages", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    expect(await (await buildApp().request("/api/me")).json()).toMatchObject({
      kind: "signedIn",
      user: { uid: "ann", display_name: "Ann" },
    });
  });

  test("S11: answers signed out without a log line", async () => {
    const res = await buildApp().request("/api/me");

    expect(res.status).toBe(200);
    expect(logLines).toEqual([]);
  });

  test("logs each failed request with its method, path and status", async () => {
    const app = buildApp();
    await app.request("/api/conversations/missing");
    await app.request("/api/conversations/x", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    await app.request("/");

    const failures = z
      .array(z.looseObject({ msg: z.string() }))
      .parse(logLines.map((line): unknown => JSON.parse(line)))
      .filter((entry) => entry.msg === "Dashboard request failed");
    expect(failures).toMatchObject([
      { method: "GET", path: "/api/conversations/missing", status: 404 },
      { method: "PUT", path: "/api/conversations/x", status: 400 },
    ]);
  });

  test("logs a request that throws once, as an error", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    const res = await buildApp().request("/api/presets/meetings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "new" }),
    });

    expect(res.status).toBe(500);
    const entries = z
      .array(z.looseObject({ msg: z.string(), level: z.number() }))
      .parse(logLines.map((line): unknown => JSON.parse(line)))
      .filter((entry) => entry.level >= 40);
    expect(entries).toMatchObject([
      { msg: "Dashboard request threw", method: "PUT" },
    ]);
  });

  test("a body that is not JSON is a 400", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });

    const res = await buildApp().request("/api/presets/sales", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });

    expect(res.status).toBe(400);
  });
});

describe("serving on a free port", () => {
  test("listens on 127.0.0.1 at a free port and answers at the address it returns", async () => {
    desktop.signIn({ uid: "ann", name: "Ann" });
    const server = await serveOnFreePort({ app: buildApp() });
    try {
      const { port } = new URL(server.url);
      expect(Number(port)).toBeGreaterThan(0);
      const res = await fetch(`http://127.0.0.1:${port}/api/me`);
      expect(await res.json()).toMatchObject({
        kind: "signedIn",
        user: { uid: "ann", display_name: "Ann" },
      });
    } finally {
      await server.close();
    }
  });
});
