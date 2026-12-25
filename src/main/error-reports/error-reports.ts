import * as Sentry from "@sentry/electron/main";
import { z } from "zod";
import type { Logger } from "@/main/logger/logger";
import { isStep, scrubberFor, toErrorReport } from "./error-report";

export type ErrorReportsStart =
  | { kind: "on"; dsn: string }
  | { kind: "off"; reason: "dev-build" | "no-dsn" | "invalid-dsn" };

export const BUILD_DSN: unknown = import.meta.env.MAIN_VITE_ERROR_REPORTS_DSN;

export function startDecision({
  isPackaged,
  sendInDev,
  dsn,
}: {
  isPackaged: boolean;
  sendInDev: boolean;
  dsn: unknown;
}): ErrorReportsStart {
  if (!isPackaged && !sendInDev) return { kind: "off", reason: "dev-build" };
  if (dsn === undefined || dsn === "") return { kind: "off", reason: "no-dsn" };
  const parsed = z.url().safeParse(dsn);
  if (!parsed.success) return { kind: "off", reason: "invalid-dsn" };
  return { kind: "on", dsn: parsed.data };
}

const DROPPED_INTEGRATIONS: ReadonlySet<string> = new Set([
  "LocalVariablesAsync",
  "Screenshots",
  "MainProcessSession",
  "Console",
  "ElectronBreadcrumbs",
  "ElectronNet",
  "NodeFetch",
  "AdditionalContext",
]);

export type ErrorReportsStore = {
  get: (key: "enabled") => unknown;
  set: (key: "enabled", enabled: boolean) => void;
};

export type ErrorReports = {
  enabled: () => boolean;
  setEnabled: (change: { enabled: boolean }) => boolean;
  setUserId: (userId: string | null) => void;
};

const EnabledSchema = z.boolean().catch(true);

export function startErrorReports({
  start,
  store,
  homeDir,
  log,
}: {
  start: ErrorReportsStart;
  store: ErrorReportsStore;
  homeDir: string;
  log: Pick<Logger, "info">;
}): ErrorReports {
  let enabled = EnabledSchema.parse(store.get("enabled"));
  const scrub = scrubberFor({ homeDir });

  if (start.kind === "off") {
    log.info({ reason: start.reason }, "Error reports are off in this build");
  } else {
    Sentry.init({
      dsn: start.dsn,
      dataCollection: { userInfo: false },
      integrations: (defaults) =>
        defaults.filter(
          (integration) => !DROPPED_INTEGRATIONS.has(integration.name),
        ),
      beforeBreadcrumb: (breadcrumb) =>
        enabled && isStep(breadcrumb) ? breadcrumb : null,
      beforeSend: (event) => (enabled ? toErrorReport({ event, scrub }) : null),
    });
  }

  return {
    enabled: () => enabled,
    setEnabled: (change) => {
      enabled = change.enabled;
      store.set("enabled", enabled);
      log.info({ enabled }, "Error reports switched");
      return enabled;
    },
    setUserId: (userId) =>
      Sentry.setUser(userId === null ? null : { id: userId }),
  };
}
