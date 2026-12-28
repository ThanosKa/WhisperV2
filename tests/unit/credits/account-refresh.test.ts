import { beforeEach, describe, expect, test, vi } from "vitest";
import type { CurrentUser } from "@/main/auth/current-user";
import { createAiSettings } from "@/main/agent/ai-settings";
import {
  FOCUS_REFRESH_EVERY_MS,
  createAccountRefresh,
} from "@/main/credits/account-refresh";
import { createCredits } from "@/main/credits/credits";
import type { AgentFailureCode } from "@/shared/agent-contract";
import {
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
let clock: number;

beforeEach(() => {
  whisperApp = createFakeWhisperApp();
  clock = 1_000_000;
});

const setup = () => {
  const windows = createWindowsRecorder();
  const client = {
    apiBaseUrl: whisperApp.baseUrl,
    fetch: whisperApp.fetch,
    currentUser: () => signedIn,
    windows,
  };
  const account = createAccountRefresh({
    credits: createCredits(client),
    aiSettings: createAiSettings(client),
    now: () => clock,
  });
  return { account, windows };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const reads = () =>
  whisperApp.requests.filter(
    (request) =>
      request === "GET /api/credits" || request === "GET /api/settings/ai",
  );

describe("the account refresh", () => {
  test("a window gaining focus reads the Credits and AI settings again, at most once per interval", async () => {
    const { account } = setup();

    account.onWindowFocus();
    await vi.waitFor(() => expect(reads()).toHaveLength(2));
    clock += FOCUS_REFRESH_EVERY_MS - 1;
    account.onWindowFocus();
    clock += 1;
    account.onWindowFocus();

    await vi.waitFor(() => expect(reads()).toHaveLength(4));
    expect(reads().toSorted()).toEqual([
      "GET /api/credits",
      "GET /api/credits",
      "GET /api/settings/ai",
      "GET /api/settings/ai",
    ]);
  });

  test("a focus right after another refresh reads nothing", async () => {
    const { account } = setup();

    account.refresh();
    account.onWindowFocus();
    await settle();

    expect(reads()).toHaveLength(2);
  });

  test("the new balance and settings reach every window", async () => {
    const { account, windows } = setup();

    account.refresh();

    await vi.waitFor(() =>
      expect(
        windows.argsSentTo({
          window: "settings",
          channel: "settings:ai-changed",
        }),
      ).toEqual([[whisperApp.aiSettings]]),
    );
    await vi.waitFor(() =>
      expect(
        windows.argsSentTo({ window: "header", channel: "credits:changed" }),
      ).toHaveLength(1),
    );
  });

  test.each<{ code: AgentFailureCode; reads: number }>([
    { code: "out_of_credits", reads: 2 },
    { code: "model_not_allowed", reads: 2 },
    { code: "network", reads: 0 },
    { code: "upstream", reads: 0 },
  ])(
    "an agent failure $code reads them again: $reads reads",
    async ({ code, reads: expected }) => {
      const { account } = setup();

      account.afterFailure({ code, message: "failed" });
      await settle();

      expect(reads()).toHaveLength(expected);
    },
  );
});
