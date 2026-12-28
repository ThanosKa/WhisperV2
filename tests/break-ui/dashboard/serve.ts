import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import {
  createDashboardApp,
  type AppType,
} from "@/main/dashboard/dashboard-app";
import {
  createMemoryDashboardData,
  type MemoryDesktop,
} from "@/tests/support/memory-dashboard-data";
import { dashboardFixture, memoryDesktopOf } from "./fixture";
import {
  dashboardStateOf,
  dataSetIn,
  STATE_PARAM,
  toggleScript,
  type DashboardState,
} from "./state-toggle";

const PORT = 5179;
const STATE_COOKIE = "break-ui-dashboard";
const UID = "break-ui";

const quiet = { warn: () => undefined, error: () => undefined };

const desktopIn = (state: DashboardState): MemoryDesktop => {
  const desktop = memoryDesktopOf(
    dashboardFixture({
      dataSet: dataSetIn(state),
      uid: UID,
      now: Math.floor(Date.now() / 1000),
    }),
  );
  return state === "signed-out" ? { ...desktop, user: null } : desktop;
};

export function createHarness({ staticDir }: { staticDir: string }) {
  const apps = new Map<DashboardState, AppType>();
  const appIn = (state: DashboardState): AppType => {
    const running = apps.get(state);
    if (running) return running;
    const app = createDashboardApp({
      data: createMemoryDashboardData(desktopIn(state)),
      notifyPresetUpdate: () => undefined,
      log: quiet,
      staticDir,
    });
    apps.set(state, app);
    return app;
  };

  return new Hono().all("*", async (c) => {
    const kept = dashboardStateOf(getCookie(c, STATE_COOKIE)) ?? "demo";
    const { pathname } = new URL(c.req.url);

    if (pathname.startsWith("/api/")) {
      if (kept === "loading" && pathname !== "/api/me")
        await new Promise(() => undefined);
      if (kept === "error" && pathname !== "/api/me")
        return c.json({ error: "Internal Server Error" }, 500);
      return appIn(kept).fetch(c.req.raw);
    }

    if (c.req.header("sec-fetch-dest") !== "document")
      return appIn(kept).fetch(c.req.raw);

    const asked = dashboardStateOf(c.req.query(STATE_PARAM));
    if (asked === null) {
      const url = new URL(c.req.url);
      url.searchParams.set(STATE_PARAM, kept);
      return c.redirect(`${url.pathname}${url.search}`, 302);
    }

    const page = await appIn(asked).fetch(c.req.raw);
    setCookie(c, STATE_COOKIE, asked);
    const type = page.headers.get("content-type") ?? "";
    if (!type.includes("text/html")) return page;
    const html = await page.text();
    return c.html(html.replace("</head>", `${toggleScript(asked)}</head>`));
  });
}

export async function main({ repo }: { repo: string }): Promise<void> {
  const staticDir = resolve(repo, "whisper_web/out");
  if (!existsSync(resolve(staticDir, "index.html")))
    throw new Error("Build the dashboard first: pnpm run build:web");
  const server = serve({
    fetch: createHarness({ staticDir }).fetch,
    hostname: "127.0.0.1",
    port: PORT,
  });
  server.on("listening", () => {
    process.stdout.write(
      `Dashboard harness: http://127.0.0.1:${PORT}/activity/\n`,
    );
  });
  await new Promise((_, reject) => {
    server.on("error", reject);
  });
}
