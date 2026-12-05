import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { pino } from "pino";
import { createWebApp } from "@/main/webStack/web-app";
import {
  FIXTURE_NOW,
  fixtureState,
  type FixtureState,
} from "../../../whisper_web/__tests__/support/fixture";
import {
  createFailingDataRepositories,
  createFailingRepositories,
  createMemoryRepositories,
} from "./memory-repositories";
import { isScenario, SCENARIOS, type Scenario } from "./scenarios";

const here = path.dirname(fileURLToPath(import.meta.url));
const staticDir = path.resolve(here, "../../../../whisper_web/out");
const port = Number(process.env["SCREENS_PORT"]);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error("Set SCREENS_PORT to a free port");
}

const log = pino({
  level: process.env["SCREENS_LOG"] ? "warn" : "silent",
});

const emptyState = (): FixtureState => ({
  ...fixtureState(),
  sessions: [],
  presets: [],
  details: {},
  userQuestionCount: 0,
});

const buildApp = (scenario: Scenario) => {
  const state = scenario === "empty" ? emptyState() : fixtureState();
  const fixtureUser = state.user;
  if (!fixtureUser) throw new Error("fixture has no user");
  const working = createMemoryRepositories({ state, users: [fixtureUser] });
  const repositories =
    scenario === "fail"
      ? createFailingRepositories()
      : scenario === "faildata"
        ? createFailingDataRepositories(working)
        : working;
  const signedIn = scenario !== "signedout";
  return createWebApp({
    repositories,
    currentUserId: () => (signedIn ? fixtureUser.uid : null),
    currentCloudUser: () => null,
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

const router = new Hono().all("*", (c) => {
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
  return app.fetch(c.req.raw);
});

serve({ fetch: router.fetch, hostname: "127.0.0.1", port }, () => {
  process.stdout.write(`screens server on ${port}\n`);
});
