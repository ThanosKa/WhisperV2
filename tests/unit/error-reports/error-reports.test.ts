import { beforeEach, describe, expect, test, vi } from "vitest";
import * as Sentry from "@sentry/electron/main";
import type { Breadcrumb, ErrorEvent } from "@sentry/electron/main";
import {
  startDecision,
  startErrorReports,
  type ErrorReportsStart,
  type ErrorReportsStore,
} from "@/main/error-reports/error-reports";

const DSN = "https://token@s1.eu.betterstackdata.com/42";

const memoryStore = (saved?: unknown): ErrorReportsStore => {
  const values = new Map<string, unknown>(
    saved === undefined ? [] : [["enabled", saved]],
  );
  return {
    get: (key) => values.get(key),
    set: (key, enabled) => {
      values.set(key, enabled);
    },
  };
};

const log = { info: vi.fn() };

const start = ({
  begin = { kind: "on", dsn: DSN },
  store = memoryStore(),
}: {
  begin?: ErrorReportsStart;
  store?: ErrorReportsStore;
} = {}) =>
  startErrorReports({ start: begin, store, homeDir: "/Users/ann", log });

const initOptions = () => {
  const options = vi.mocked(Sentry.init).mock.calls[0]?.[0];
  if (options === undefined) throw new Error("Sentry was not started");
  return options;
};

const crash: ErrorEvent = {
  type: undefined,
  exception: { values: [{ type: "Error", value: "boom for ann@example.com" }] },
  user: { id: "uid-1", email: "ann@example.com" },
};

const sendThrough = (event: ErrorEvent) =>
  initOptions().beforeSend?.(event, {});

const breadcrumbThrough = (breadcrumb: Breadcrumb) =>
  initOptions().beforeBreadcrumb?.(breadcrumb);

beforeEach(() => {
  log.info.mockReset();
});

describe("startDecision", () => {
  test("a dev build sends nothing unless it asks to", () => {
    expect(
      startDecision({ isPackaged: false, sendInDev: false, dsn: DSN }),
    ).toEqual({
      kind: "off",
      reason: "dev-build",
    });
    expect(
      startDecision({ isPackaged: false, sendInDev: true, dsn: DSN }),
    ).toEqual({
      kind: "on",
      dsn: DSN,
    });
  });

  test("a packaged build sends only with a valid DSN", () => {
    expect(
      startDecision({ isPackaged: true, sendInDev: false, dsn: DSN }),
    ).toEqual({
      kind: "on",
      dsn: DSN,
    });
    expect(
      startDecision({ isPackaged: true, sendInDev: false, dsn: undefined }),
    ).toEqual({
      kind: "off",
      reason: "no-dsn",
    });
    expect(
      startDecision({ isPackaged: true, sendInDev: false, dsn: "" }),
    ).toEqual({
      kind: "off",
      reason: "no-dsn",
    });
    expect(
      startDecision({ isPackaged: true, sendInDev: false, dsn: "not a url" }),
    ).toEqual({
      kind: "off",
      reason: "invalid-dsn",
    });
  });
});

describe("startErrorReports", () => {
  test("starts nothing and says why once when the build sends nothing", () => {
    start({ begin: { kind: "off", reason: "no-dsn" } });

    expect(Sentry.init).not.toHaveBeenCalled();
    expect(log.info).toHaveBeenCalledTimes(1);
    expect(log.info).toHaveBeenCalledWith(
      { reason: "no-dsn" },
      "Error reports are off in this build",
    );
  });

  test("starts Sentry on the DSN without collecting user info", () => {
    start();

    expect(initOptions()).toMatchObject({
      dsn: DSN,
      dataCollection: { userInfo: false },
    });
  });

  test("drops the integrations that collect more than an error report", () => {
    start();
    const named = (name: string) => ({ name });
    const defaults = [
      "LocalVariablesAsync",
      "Screenshots",
      "MainProcessSession",
      "Console",
      "ElectronBreadcrumbs",
      "ElectronNet",
      "NodeFetch",
      "AdditionalContext",
      "SentryMinidump",
      "OnUncaughtException",
      "OnUnhandledRejection",
      "LinkedErrors",
    ].map(named);

    const integrations = initOptions().integrations;
    if (typeof integrations !== "function")
      throw new Error("integrations is not a filter");

    expect(integrations(defaults).map(({ name }) => name)).toEqual([
      "SentryMinidump",
      "OnUncaughtException",
      "OnUnhandledRejection",
      "LinkedErrors",
    ]);
  });

  test("sends a scrubbed report, and only step breadcrumbs", () => {
    start();

    expect(sendThrough(crash)).toEqual({
      type: undefined,
      exception: { values: [{ type: "Error", value: "boom for [email]" }] },
      user: { id: "uid-1" },
    });
    expect(
      breadcrumbThrough({ category: "step", message: "pressed Listen" }),
    ).toEqual({
      category: "step",
      message: "pressed Listen",
    });
    expect(
      breadcrumbThrough({ category: "console", message: "hello" }),
    ).toBeNull();
  });

  test("the switch stops reports at once, starts them again, and is remembered", () => {
    const store = memoryStore();
    const reports = start({ store });

    expect(reports.enabled()).toBe(true);
    expect(reports.setEnabled({ enabled: false })).toBe(false);
    expect(sendThrough(crash)).toBeNull();
    expect(breadcrumbThrough({ category: "step", message: "quit" })).toBeNull();
    expect(store.get("enabled")).toBe(false);

    reports.setEnabled({ enabled: true });
    expect(sendThrough(crash)).not.toBeNull();
  });

  test("starts switched off when the user turned it off before, and on when the saved value is unreadable", () => {
    expect(start({ store: memoryStore(false) }).enabled()).toBe(false);
    expect(start({ store: memoryStore("yes") }).enabled()).toBe(true);
  });

  test("tags reports with the user id only, and clears it on sign-out", () => {
    const reports = start();

    reports.setUserId("uid-1");
    reports.setUserId(null);

    expect(vi.mocked(Sentry.setUser).mock.calls).toEqual([
      [{ id: "uid-1" }],
      [null],
    ]);
  });
});
