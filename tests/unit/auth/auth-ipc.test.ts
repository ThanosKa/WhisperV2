import { afterEach, beforeEach, describe, expect, test } from "vitest";
import Store from "electron-store";
import sqliteClient from "../../../src/main/db/sqlite-client";
import { createSessionRepository } from "../../../src/main/db/repositories/session";
import { createUserRepository } from "../../../src/main/db/repositories/user";
import { startAuth, type Auth } from "../../../src/main/auth/auth";
import { registerAuthIpc } from "../../../src/main/auth/auth-ipc";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "../../support/from-renderer";
import {
  createFakeWhisperApp,
  type FakeWhisperApp,
} from "../../support/fake-whisper-app";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "../../support/windows-recorder";

// The sign-in channels and the user notices, on the real `auth` over `:memory:`, with WhisperAPP faked
// and the windows recorded.

let whisperApp: FakeWhisperApp;
let auth: Auth;
let windows: WindowsRecorder;
let opened: string[];

beforeEach(async () => {
  sqliteClient.connect(":memory:");
  sqliteClient.initTables();
  const db = sqliteClient.getDb();
  whisperApp = createFakeWhisperApp();
  opened = [];
  // Signed out: the store (electron-store's stand-in) holds nothing.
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
  sqliteClient.close();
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
  const started = await invoke("start-webapp-auth");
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
  test("registers the four sign-in channels and the sign-in notice", () => {
    expect(channelsRegisteredWith("handle").sort()).toEqual([
      "get-current-user",
      "reset-auth-state",
      "sign-out",
      "start-webapp-auth",
    ]);
    expect(channelsRegisteredWith("on")).toEqual(["auth-started"]);
  });

  test("sign-in opens the session page, then the windows show the user", async () => {
    await expect(invoke("get-current-user")).resolves.toMatchObject({
      isLoggedIn: false,
      currentUser: null,
    });

    await signIn();

    expect(opened).toEqual([
      expect.stringMatching(
        /^https:\/\/whisper-app\.test\/session\/session-1-/,
      ),
    ]);
    await expect(invoke("get-current-user")).resolves.toMatchObject({
      isLoggedIn: true,
      currentUserId: "ann",
      currentUser: { uid: "ann", displayName: "Ann", plan: "pro" },
    });
    for (const window of ["header", "settings"] as const) {
      expect(
        windows.argsSentTo({ window, channel: "user-state-changed" }),
      ).toEqual([
        [expect.objectContaining({ isLoggedIn: true, currentUserId: "ann" })],
      ]);
    }
  });

  test("sign-out tells every window, clears the dashboard copy of the user and reloads the window", async () => {
    await signIn();
    windows.requests.length = 0;

    await expect(invoke("sign-out")).resolves.toEqual({ success: true });

    await expect(invoke("get-current-user")).resolves.toMatchObject({
      isLoggedIn: false,
    });
    expect(
      windows
        .argsSentTo({ window: "header", channel: "user-state-changed" })
        .at(-1),
    ).toEqual([
      expect.objectContaining({ isLoggedIn: false, currentUserId: null }),
    ]);
    expect(
      windows.requests.filter((request) => request.method !== "send"),
    ).toEqual([
      {
        method: "executeJavaScript",
        window: "header",
        code: expect.stringContaining(
          "localStorage.removeItem('whisper_user')",
        ),
      },
      { method: "reload", window: "header" },
      {
        method: "executeJavaScript",
        window: "settings",
        code: expect.stringContaining(
          "localStorage.removeItem('whisper_user')",
        ),
      },
      { method: "reload", window: "settings" },
    ]);
  });

  test("one window starting sign-in tells every window", () => {
    fromRenderer({ method: "on", channel: "auth-started" });

    expect(windows.eventsTo("header")).toEqual([["auth-started"]]);
    expect(windows.eventsTo("settings")).toEqual([["auth-started"]]);
  });

  test("resetting the auth state is left to the renderer", async () => {
    await expect(invoke("reset-auth-state")).resolves.toEqual({
      success: true,
    });
  });
});
