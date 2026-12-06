import { afterEach, beforeEach, describe, expect, test } from "vitest";
import Store from "electron-store";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import { createSessionRepository } from "@/main/db/repositories/session";
import { createUserRepository } from "@/main/db/repositories/user";
import { startAuth, type Auth } from "@/main/auth/auth";
import { registerAuthIpc } from "@/main/auth/auth-ipc";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";
import {
  createFakeWhisperApp,
  type FakeWhisperApp,
} from "@/tests/support/fake-whisper-app";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "@/tests/support/windows-recorder";

let whisperApp: FakeWhisperApp;
let auth: Auth;
let windows: WindowsRecorder;
let opened: string[];

let db: Database.Database;

beforeEach(async () => {
  db = openDatabase({ path: ":memory:" });
  whisperApp = createFakeWhisperApp();
  opened = [];
  auth = await startAuth({
    store: new Store(),
    apiBaseUrl: whisperApp.baseUrl,
    fetch: whisperApp.fetch,
    openBrowser: async (url) => void opened.push(url),
    users: createUserRepository({ db }),
    sessions: createSessionRepository({ db }),
  });
  windows = createWindowsRecorder({ open: ["header", "settings"] });
  registerAuthIpc({ auth, windows });
});

afterEach(() => {
  db.close();
});

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

const ann = {
  uid: "ann",
  email: "ann@example.com",
  displayName: "Ann",
  plan: "pro",
};

const signIn = async () => {
  const started = await invoke("auth:start-webapp-auth");
  if (
    typeof started !== "object" ||
    started === null ||
    !("sessionUuid" in started) ||
    typeof started.sessionUuid !== "string"
  ) {
    throw new Error("sign-in did not start");
  }
  whisperApp.signInInBrowser({
    sessionUuid: started.sessionUuid,
    profile: ann,
  });
  await auth.completeSignIn({ sessionUuid: started.sessionUuid });
};

describe("registerAuthIpc", () => {
  test("registers the three sign-in channels and the sign-in notice", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "auth:get-current-user",
      "auth:start-webapp-auth",
      "settings:sign-out",
    ]);
    expect(channelsRegisteredWith("on")).toEqual(["auth:notify-started"]);
  });

  test("sign-in opens the session page, then the windows show the user", async () => {
    await expect(invoke("auth:get-current-user")).resolves.toMatchObject({
      isLoggedIn: false,
      currentUser: null,
    });

    await signIn();

    expect(opened).toEqual([
      expect.stringMatching(
        /^https:\/\/whisper-app\.test\/session\/session-1-/,
      ),
    ]);
    const annState = {
      isLoggedIn: true,
      currentUser: {
        uid: "ann",
        displayName: "Ann",
        email: "ann@example.com",
        plan: { name: "pro", limits: null },
      },
    };
    await expect(invoke("auth:get-current-user")).resolves.toEqual(annState);
    for (const window of ["header", "settings"] as const) {
      expect(
        windows.argsSentTo({ window, channel: "auth:user-state-changed" }),
      ).toEqual([[annState]]);
    }
  });

  test("sign-out tells every window and reloads it, so the dashboard asks who is signed in again", async () => {
    await signIn();
    windows.requests.length = 0;

    await expect(invoke("settings:sign-out")).resolves.toEqual({
      success: true,
    });

    await expect(invoke("auth:get-current-user")).resolves.toMatchObject({
      isLoggedIn: false,
    });
    expect(
      windows
        .argsSentTo({ window: "header", channel: "auth:user-state-changed" })
        .at(-1),
    ).toEqual([{ isLoggedIn: false, currentUser: null }]);
    expect(
      windows.requests.filter((request) => request.method !== "send"),
    ).toEqual([
      { method: "reload", window: "header" },
      { method: "reload", window: "settings" },
    ]);
  });

  test("one window starting sign-in tells every window", () => {
    fromRenderer({ method: "on", channel: "auth:notify-started" });

    expect(windows.eventsTo("header")).toEqual([["auth:notify-started"]]);
    expect(windows.eventsTo("settings")).toEqual([["auth:notify-started"]]);
  });
});
