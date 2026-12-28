import { beforeEach, describe, expect, test } from "vitest";
import type { CurrentUser } from "@/main/auth/current-user";
import { createCredits } from "@/main/credits/credits";
import { CREDITS } from "@/tests/support/agent-events";
import {
  DEFAULT_CREDITS,
  createFakeWhisperApp,
  type FakeWhisperApp,
} from "@/tests/support/fake-whisper-app";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

const signedIn: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "session-1",
  profile: { uid: "ann" },
};

let whisperApp: FakeWhisperApp;
let user: CurrentUser;

beforeEach(() => {
  whisperApp = createFakeWhisperApp();
  user = signedIn;
});

const setup = () => {
  const windows = createWindowsRecorder();
  const credits = createCredits({
    apiBaseUrl: whisperApp.baseUrl,
    fetch: whisperApp.fetch,
    currentUser: () => user,
    windows,
  });
  const shown = () =>
    windows.argsSentTo({ window: "header", channel: "credits:changed" });
  return { credits, shown };
};

const planGrant = DEFAULT_CREDITS.grants[0];

describe("Credits", () => {
  test("another account's balance is cleared before the new one is read, and signing out clears it", async () => {
    const { credits, shown } = setup();
    await credits.refresh();

    user = {
      kind: "signedIn",
      sessionUuid: "session-2",
      profile: { uid: "bob" },
    };
    const reading = credits.refresh();
    expect(credits.get()).toBeNull();
    await reading;
    user = { kind: "signedOut" };
    await credits.refresh();

    expect(shown().map(([credits]) => credits?.balance ?? null)).toEqual([
      DEFAULT_CREDITS.balance,
      null,
      DEFAULT_CREDITS.balance,
      null,
    ]);
  });

  test("a refresh tells every window the balance and its grants", async () => {
    const { credits, shown } = setup();

    await credits.refresh();

    expect(shown()).toEqual([[credits.get()]]);
    expect(credits.get()?.balance).toBe(DEFAULT_CREDITS.balance);
    expect(credits.get()?.grants[0]).toEqual({
      source: "plan",
      remaining: planGrant?.remaining,
      expiresAt: planGrant?.expiresAt,
    });
  });

  test("a charged agent call shows its new balance at once, then the fresh split", async () => {
    const { credits, shown } = setup();
    await credits.refresh();
    whisperApp.credits = { ...DEFAULT_CREDITS, balance: CREDITS.balance };

    credits.afterCall(CREDITS);

    expect(credits.get()?.balance).toBe(CREDITS.balance);
    await expect.poll(() => shown().length).toBe(3);
    expect(credits.get()).toMatchObject({ balance: CREDITS.balance });
  });

  test("signed out, the windows hear there is no balance and nothing is fetched", async () => {
    user = { kind: "signedOut" };
    const { credits, shown } = setup();

    await credits.refresh();

    expect(shown()).toEqual([[null]]);
    expect(whisperApp.requests).toEqual([]);
  });

  test("a failed read keeps the last balance", async () => {
    const { credits } = setup();
    await credits.refresh();
    whisperApp.answerOnceWith({
      path: "/api/credits",
      status: 500,
      body: { success: false, error: "Failed to read Credits", code: 500 },
    });

    await credits.refresh();

    expect(credits.get()?.balance).toBe(DEFAULT_CREDITS.balance);
  });
});
