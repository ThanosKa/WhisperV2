import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type Store from "electron-store";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import { createSessionRepository } from "@/main/db/repositories/session";
import { createUserRepository } from "@/main/db/repositories/user";
import { startAuth } from "@/main/auth/auth";
import type { CurrentUser } from "@/main/auth/current-user";
import {
  createFakeWhisperApp,
  type FakeWhisperApp,
} from "@/tests/support/fake-whisper-app";

const { default: RealStore } = await vi.importActual<{ default: typeof Store }>(
  "electron-store",
);

let db: Database.Database;
let storeDir: string;
let whisperApp: FakeWhisperApp;
let opened: string[];

beforeEach(() => {
  db = openDatabase({ path: ":memory:" });
  storeDir = fs.mkdtempSync(path.join(os.tmpdir(), "whisper-auth-"));
  whisperApp = createFakeWhisperApp();
  opened = [];
});

afterEach(() => {
  db.close();
  fs.rmSync(storeDir, { recursive: true, force: true });
});

const ann = {
  uid: "ann",
  email: "ann@example.com",
  displayName: "Ann",
  plan: "pro",
  apiQuota: { daily: 100 },
  sttQuota: { minutes: 60 },
};
const bob = {
  uid: "bob",
  email: "bob@example.com",
  displayName: "Bob",
  plan: "free",
};

const storeOnDisk = () =>
  new RealStore<Record<string, unknown>>({
    name: "auth-session",
    cwd: storeDir,
  });

const storedValues = () => ({ ...storeOnDisk().store });

const launch = () =>
  startAuth({
    store: storeOnDisk(),
    apiBaseUrl: whisperApp.baseUrl,
    fetch: whisperApp.fetch,
    openBrowser: async (url) => {
      opened.push(url);
    },
    users: createUserRepository({ db }),
    sessions: createSessionRepository({ db }),
  });

const signInThroughBrowser = async ({
  auth,
  profile,
}: {
  auth: Awaited<ReturnType<typeof launch>>;
  profile: typeof ann | typeof bob;
}) => {
  const started = await auth.startSignIn();
  if (!started.success) throw new Error(started.error);
  whisperApp.signInInBrowser({ sessionUuid: started.sessionUuid, profile });
  await auth.completeSignIn({ sessionUuid: started.sessionUuid });
  return started.sessionUuid;
};

const uidOf = (user: CurrentUser) =>
  user.kind === "signedIn" ? user.profile.uid : null;

describe("auth", () => {
  test("starts signed out when nothing is stored", async () => {
    const auth = await launch();

    expect(auth.currentUser()).toEqual({ kind: "signedOut" });
    expect(whisperApp.requests).toEqual([]);
  });

  test("sign-in opens the session page, then stores the user from WhisperAPP", async () => {
    const auth = await launch();

    const sessionUuid = await signInThroughBrowser({ auth, profile: ann });

    expect(opened).toEqual([`${whisperApp.baseUrl}/session/${sessionUuid}`]);
    expect(auth.currentUser()).toEqual({
      kind: "signedIn",
      sessionUuid,
      profile: ann,
    });
    expect(
      createUserRepository({ db }).getById({ userId: "ann" }),
    ).toMatchObject({
      uid: "ann",
      display_name: "Ann",
      email: "ann@example.com",
    });
  });

  test("the deep link's display name wins over WhisperAPP's", async () => {
    const auth = await launch();
    whisperApp.signInInBrowser({ sessionUuid: "from-link-0000", profile: ann });

    await auth.completeSignIn({
      sessionUuid: "from-link-0000",
      deepLinkUser: {
        uid: "ann",
        email: "ann@example.com",
        displayName: "Ann B.",
      },
    });

    expect(auth.currentUser()).toMatchObject({
      kind: "signedIn",
      profile: { uid: "ann", displayName: "Ann B.", plan: "pro" },
    });
  });

  test("a sign-in WhisperAPP refuses, or answers with a profile that does not parse, throws and keeps the user", async () => {
    const auth = await launch();
    await signInThroughBrowser({ auth, profile: ann });

    await expect(
      auth.completeSignIn({ sessionUuid: "never-signed-in" }),
    ).rejects.toThrow("HTTP 404: Session validation failed");
    whisperApp.signInInBrowser({
      sessionUuid: "bad-profile-0000",
      profile: bob,
    });
    whisperApp.answerOnceWith({
      path: "/api/auth/user-by-session/bad-profile-0000",
      body: { success: true, data: { email: "no-uid@example.com" } },
    });
    await expect(
      auth.completeSignIn({ sessionUuid: "bad-profile-0000" }),
    ).rejects.toThrow("unexpected profile");

    expect(uidOf(auth.currentUser())).toBe("ann");
  });

  test("a profile whose uid is the text 'undefined' or 'null' does not parse", async () => {
    const auth = await launch();

    for (const uid of ["undefined", "null"]) {
      whisperApp.signInInBrowser({
        sessionUuid: `${uid}-uid-0000`,
        profile: { ...bob, uid },
      });
      await expect(
        auth.completeSignIn({ sessionUuid: `${uid}-uid-0000` }),
      ).rejects.toThrow("unexpected profile");
    }

    expect(auth.currentUser()).toEqual({ kind: "signedOut" });
  });

  test("a failed start of sign-in answers the error and opens no page", async () => {
    const auth = await launch();
    whisperApp.answerOnceWith({
      path: "/api/auth/session/init",
      body: { success: false, error: "Busy" },
    });

    expect(await auth.startSignIn()).toEqual({
      success: false,
      error: "Invalid session initialization response",
    });
    expect(opened).toEqual([]);
  });

  test("the stored user survives a restart while WhisperAPP still accepts the session", async () => {
    const sessionUuid = await signInThroughBrowser({
      auth: await launch(),
      profile: ann,
    });

    const restarted = await launch();

    expect(restarted.currentUser()).toEqual({
      kind: "signedIn",
      sessionUuid,
      profile: ann,
    });
  });

  test("the store keeps only the session id; the profile comes from WhisperAPP", async () => {
    const sessionUuid = await signInThroughBrowser({
      auth: await launch(),
      profile: ann,
    });

    expect(storedValues()).toEqual({ sessionUuid });
  });

  test("a profile an older release stored is dropped on restart, and the user is restored from WhisperAPP", async () => {
    whisperApp.signInInBrowser({ sessionUuid: "older-0000", profile: ann });
    storeOnDisk().set({
      sessionUuid: "older-0000",
      userProfile: { ...ann, displayName: "Stale Ann" },
    });

    const restarted = await launch();

    expect(restarted.currentUser()).toEqual({
      kind: "signedIn",
      sessionUuid: "older-0000",
      profile: ann,
    });
    expect(storedValues()).toEqual({ sessionUuid: "older-0000" });
  });

  test("a restart signs out, and forgets the stored user, when WhisperAPP no longer accepts the session", async () => {
    const sessionUuid = await signInThroughBrowser({
      auth: await launch(),
      profile: ann,
    });
    whisperApp.expire({ sessionUuid });

    expect((await launch()).currentUser()).toEqual({ kind: "signedOut" });

    whisperApp.requests.length = 0;
    expect((await launch()).currentUser()).toEqual({ kind: "signedOut" });
    expect(whisperApp.requests).toEqual([]);
  });

  test("sign-out clears the user, also after a restart, and ends the user's open sessions", async () => {
    const auth = await launch();
    await signInThroughBrowser({ auth, profile: ann });
    const sessions = createSessionRepository({ db });
    const listenId = sessions.create({ userId: "ann", type: "listen" });
    if (!listenId) throw new Error("No session created");

    await auth.signOut();

    expect(auth.currentUser()).toEqual({ kind: "signedOut" });
    expect(sessions.getById(listenId)?.ended_at).toEqual(expect.any(Number));
    expect((await launch()).currentUser()).toEqual({ kind: "signedOut" });
  });

  test("switching users fires the notice once, with the new user", async () => {
    const auth = await launch();
    await signInThroughBrowser({ auth, profile: ann });
    const notices: CurrentUser[] = [];
    auth.subscribe((user) => notices.push(user));

    await signInThroughBrowser({ auth, profile: bob });

    expect(notices.map(uidOf)).toEqual(["bob"]);
  });

  test("the notice fires on sign-in and sign-out, but not when the user stays the same", async () => {
    const auth = await launch();
    const notices: CurrentUser[] = [];
    auth.subscribe((user) => notices.push(user));

    await auth.signOut();
    await signInThroughBrowser({ auth, profile: ann });
    await signInThroughBrowser({ auth, profile: { ...ann, plan: "team" } });
    await auth.signOut();
    await auth.signOut();

    expect(notices.map((user) => user.kind)).toEqual(["signedIn", "signedOut"]);
  });

  test("an unsubscribed listener hears nothing more", async () => {
    const auth = await launch();
    const notices: CurrentUser[] = [];
    const listener = (user: CurrentUser) => notices.push(user);
    auth.subscribe(listener);
    await signInThroughBrowser({ auth, profile: ann });

    auth.unsubscribe(listener);
    await auth.signOut();

    expect(notices.map(uidOf)).toEqual(["ann"]);
  });
});
