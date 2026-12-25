import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Store from "electron-store";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import { createSessionRepository } from "@/main/db/repositories/session";
import { startAuth, type Auth } from "@/main/auth/auth";
import { registerAuthIpc } from "@/main/auth/auth-ipc";
import { setupDeepLinks, type ProtocolApp } from "@/main/deep-links";
import {
  createFakeWhisperApp,
  type FakeWhisperApp,
} from "@/tests/support/fake-whisper-app";
import { buildListen } from "@/tests/support/listen-setup";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

const { lines } = vi.hoisted(() => ({ lines: [] as string[] }));

vi.mock("@/main/logger/logger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/main/logger/logger")>();
  return {
    ...actual,
    logger: actual.createLogger({
      level: "debug",
      pretty: false,
      destination: { write: (line: string) => void lines.push(line) },
    }),
  };
});

const sessionUuid = "5f1c9a7e-3b2d-4c8e-9f10-abcdef123456";
const ada = {
  uid: "uid-ada-4821",
  email: "ada.lovelace@example.org",
  displayName: "Ada Lovelace",
};
const signInLink = `whisper://login?sessionUuid=${sessionUuid}&uid=${ada.uid}&email=ada.lovelace%40example.org&displayName=Ada%20Lovelace`;
const secrets = [
  sessionUuid,
  ada.uid,
  ada.email,
  "ada.lovelace%40example.org",
  ada.displayName,
  "Ada%20Lovelace",
];

let db: Database.Database;
let whisperApp: FakeWhisperApp;
let auth: Auth;

beforeEach(async () => {
  db = openDatabase({ path: ":memory:" });
  whisperApp = createFakeWhisperApp();
  auth = await startAuth({
    store: new Store(),
    apiBaseUrl: whisperApp.baseUrl,
    fetch: whisperApp.fetch,
    openBrowser: async () => undefined,
    sessions: createSessionRepository({ db }),
  });
  whisperApp.signInInBrowser({ sessionUuid, profile: ada });
  lines.length = 0;
});

afterEach(() => {
  db.close();
});

const fakeApp = () =>
  Object.assign(new EventEmitter(), {
    isPackaged: true,
    isDefaultProtocolClient: () => true,
    setAsDefaultProtocolClient: () => true,
  }) satisfies ProtocolApp;

const startDeepLinks = ({
  platform,
  argv = ["Whisper"],
}: {
  platform: NodeJS.Platform;
  argv?: string[];
}) => {
  const app = fakeApp();
  const windows = createWindowsRecorder({ open: ["header", "settings"] });
  registerAuthIpc({ auth, windows });
  const deepLinks = setupDeepLinks({
    app,
    windows,
    platform,
    argv,
    execPath: "/Whisper",
    defaultApp: false,
  });
  return { app, deepLinks };
};

const signedIn = () =>
  vi.waitFor(() => expect(auth.currentUser().kind).toBe("signedIn"));

const leakedSecrets = () =>
  secrets.filter((secret) => lines.some((line) => line.includes(secret)));

describe("deep link logs", () => {
  test("a sign-in link signs in without logging the session id, uid, email or name", async () => {
    const { app, deepLinks } = startDeepLinks({ platform: "darwin" });
    app.emit("open-url", { preventDefault: () => undefined }, signInLink);
    deepLinks.start({ auth, dashboardUrl: "http://127.0.0.1:5000" });

    await signedIn();

    expect(lines.length).toBeGreaterThan(0);
    expect(leakedSecrets()).toEqual([]);
  });

  test("starting a session and ending the ones left open logs no uid", () => {
    const sessions = createSessionRepository({ db });
    sessions.create({ userId: ada.uid, type: "listen" });
    const keep = sessions.create({ userId: ada.uid, type: "listen" });
    sessions.endOtherListens({ userId: ada.uid, keep });

    expect(lines.length).toBeGreaterThan(0);
    expect(leakedSecrets()).toEqual([]);
  });

  test("looking for a session a crash left open logs no uid", async () => {
    const listen = buildListen({ sonioxUrl: "ws://127.0.0.1:9" });
    listen.user.current = {
      kind: "signedIn",
      sessionUuid,
      profile: { uid: ada.uid },
    };
    try {
      await listen.listenService.bootstrapRecovery();
      listen.repositories.session.create({ userId: ada.uid, type: "listen" });
      await listen.listenService.bootstrapRecovery();
      const sessionId = listen.repositories.session.create({
        userId: ada.uid,
        type: "listen",
      });
      if (!sessionId) throw new Error("No session created");
      listen.repositories.conversations.record.transcript({
        sessionId,
        stream: "me",
        text: "Left open by a crash",
      });
      await listen.listenService.bootstrapRecovery();
    } finally {
      listen.closeDatabase();
    }

    for (const message of [
      "Recovery: no unfinished sessions",
      "Recovery: session found but no transcripts",
      "Recovery: found stranded session",
    ]) {
      expect(lines.some((line) => line.includes(message))).toBe(true);
    }
    expect(leakedSecrets()).toEqual([]);
  });

  test("on Windows, a sign-in link in the launch or second-instance arguments logs none of them", async () => {
    const { app, deepLinks } = startDeepLinks({
      platform: "win32",
      argv: ["Whisper.exe", signInLink],
    });
    deepLinks.start({ auth, dashboardUrl: null });
    await signedIn();
    await auth.signOut();

    app.emit("second-instance", {}, ["Whisper.exe", signInLink]);
    await signedIn();

    expect(leakedSecrets()).toEqual([]);
  });
});
