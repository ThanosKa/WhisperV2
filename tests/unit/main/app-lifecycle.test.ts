import { describe, expect, test, vi } from "vitest";
import {
  createShutdown,
  reportStartupFailure,
  type StartupDialogs,
} from "@/main/app-lifecycle";
import { BackupError, NewerDatabaseError } from "@/main/db/database";

const quietLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

const recordingDialogs = ({
  calls,
  answer = 0,
}: {
  calls: string[];
  answer?: number;
}): StartupDialogs => ({
  ask: (question) => {
    calls.push(`ask ${question.title}: ${question.buttons.join(" / ")}`);
    return Promise.resolve({ response: answer });
  },
  fail: ({ title }) => {
    calls.push(`fail ${title}`);
  },
});

const startup = ({
  err,
  answer,
  openFails = false,
}: {
  err: unknown;
  answer?: number;
  openFails?: boolean;
}) => {
  const calls: string[] = [];
  const log = quietLog();
  const run = reportStartupFailure({
    err,
    dialogs: recordingDialogs({
      calls,
      ...(answer === undefined ? {} : { answer }),
    }),
    openReleasePage: () => {
      calls.push("open release page");
      return openFails
        ? Promise.reject(new Error("no browser"))
        : Promise.resolve();
    },
    quit: () => {
      calls.push("quit");
    },
    log,
  });
  return { calls, log, run };
};

const newerDatabase = () =>
  new NewerDatabaseError({ version: 9, latest: 4, missing: [], required: [] });
const failedBackup = () =>
  new BackupError({
    backup: "whisper.db.backup-v4",
    cause: new Error("ENOSPC"),
  });

describe("a failed start", () => {
  test("a database from a newer build offers the download page, then quits", async () => {
    const { calls, run } = startup({ err: newerDatabase(), answer: 0 });
    await run;

    expect(calls).toEqual([
      "ask Update Whisper: Open download page / Quit",
      "open release page",
      "quit",
    ]);
  });

  test("choosing Quit there quits without opening anything", async () => {
    const { calls, run } = startup({ err: newerDatabase(), answer: 1 });
    await run;

    expect(calls).toEqual([
      "ask Update Whisper: Open download page / Quit",
      "quit",
    ]);
  });

  test("a download page that cannot open still quits", async () => {
    const { calls, log, run } = startup({
      err: newerDatabase(),
      answer: 0,
      openFails: true,
    });
    await run;

    expect(calls.at(-1)).toBe("quit");
    expect(log.warn).toHaveBeenCalledOnce();
  });

  test("a backup that cannot be saved asks for disk space, then quits", async () => {
    const { calls, run } = startup({ err: failedBackup() });
    await run;

    expect(calls).toEqual(["fail Not enough disk space", "quit"]);
  });

  test("any other failure warns and leaves the app running", async () => {
    const { calls, run } = startup({ err: new Error("boom") });
    await run;

    expect(calls).toEqual(["fail Application Error"]);
  });
});

const shutdownWith = ({
  captureFails = false,
}: { captureFails?: boolean } = {}) => {
  const calls: string[] = [];
  const onBeforeQuit = createShutdown({
    stopCapture: () => {
      calls.push("stop capture");
      return captureFails
        ? Promise.reject(new Error("stuck"))
        : Promise.resolve();
    },
    closeDatabase: () => {
      calls.push("close database");
    },
    exit: () => {
      calls.push("exit");
    },
    log: quietLog(),
  });
  const event = { preventDefault: vi.fn() };
  return { calls, onBeforeQuit, event };
};

describe("quitting", () => {
  test("the first quit holds the app until capture stops and the database closes", async () => {
    const { calls, onBeforeQuit, event } = shutdownWith();

    await onBeforeQuit(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(calls).toEqual(["stop capture", "close database", "exit"]);
  });

  test("a quit while shutting down goes through untouched", async () => {
    const { calls, onBeforeQuit, event } = shutdownWith();
    const first = onBeforeQuit(event);
    const second = { preventDefault: vi.fn() };

    await onBeforeQuit(second);
    await first;

    expect(second.preventDefault).not.toHaveBeenCalled();
    expect(calls.filter((call) => call === "exit")).toHaveLength(1);
  });

  test("capture that fails to stop still exits, without closing the database", async () => {
    const { calls, onBeforeQuit, event } = shutdownWith({ captureFails: true });

    await onBeforeQuit(event);

    expect(calls).toEqual(["stop capture", "exit"]);
  });
});
