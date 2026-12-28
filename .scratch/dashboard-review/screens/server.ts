import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { pino } from "pino";
import { createDashboardApp } from "@/main/dashboard/dashboard-app";
import { createMemoryDashboardData } from "@desktop-tests/support/memory-dashboard-data";
import { FIXTURE_NOW, fixtureState } from "./dataset";
import { failingData, failingDataButProfile } from "./failing-data";
import { isScenario, SCENARIOS, type Scenario } from "./scenarios";
import { toggleScript } from "./toggle";
import { hugeState, oneState, worstState } from "./worst-case";

const here = path.dirname(fileURLToPath(import.meta.url));
const staticDir = path.resolve(here, "../../../../whisper_web/out");
const port = Number(process.env["SCREENS_PORT"]);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error("Set SCREENS_PORT to a free port");
}

const log = pino({
  level: process.env["SCREENS_LOG"] ? "warn" : "silent",
});

const desktopOf = (scenario: Scenario) => {
  const state = fixtureState();
  if (scenario === "empty") return { ...state, sessions: [], content: {} };
  if (scenario === "signedout") return { ...state, user: null };
  if (scenario === "worst") return worstState();
  if (scenario === "one") return oneState();
  if (scenario === "huge") return hugeState();
  return state;
};

const buildApp = (scenario: Scenario) => {
  const working = createMemoryDashboardData(desktopOf(scenario));
  const data =
    scenario === "fail"
      ? failingData()
      : scenario === "faildata"
        ? failingDataButProfile(working)
        : working;
  return createDashboardApp({
    data,
    notifyPresetUpdate: () => undefined,
    log,
    staticDir,
  });
};

// One real Hono app per scenario, built once at start. "plain" is the same
// static serving with no desktop behind it: every /api/* answers 404.
const apps = new Map<Scenario, ReturnType<typeof buildApp>>(
  SCENARIOS.map((scenario) => [scenario, buildApp(scenario)]),
);

const scenarioOf = (request: Request): Scenario | null => {
  const host = (request.headers.get("host") ?? "").split(":")[0] ?? "";
  const name = host.endsWith(".localhost") ? host.slice(0, -".localhost".length) : "";
  return isScenario(name) ? name : null;
};

const withToggle = async (response: Response) => {
  if (!process.env["SCREENS_TOGGLE"]) return response;
  if (!response.headers.get("content-type")?.includes("text/html")) return response;
  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(html.replace("</body>", `${toggleScript}</body>`), {
    status: response.status,
    headers,
  });
};

const router = new Hono().all("*", async (c) => {
  const url = new URL(c.req.url);
  if (url.pathname === "/__ping") return c.text(`fixture-now ${FIXTURE_NOW}`);
  const scenario = scenarioOf(c.req.raw);
  const app = scenario && apps.get(scenario);
  if (!app) {
    return c.text(`Unknown scenario host. Use <${SCENARIOS.join("|")}>.localhost`, 400);
  }
  if (scenario === "plain" && url.pathname.startsWith("/api/")) {
    return c.text("404 Not Found", 404);
  }
  return withToggle(await app.fetch(c.req.raw));
});

serve({ fetch: router.fetch, hostname: "127.0.0.1", port }, () => {
  process.stdout.write(`screens server on ${port}\n`);
});
