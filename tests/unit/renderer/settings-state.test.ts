import { describe, expect, test } from "vitest";
import type { UserState } from "@/shared/ipc-types";
import {
  accountLabel,
  accountOf,
  nextUpdateStatus,
  type UpdateEvent,
  type UpdateStatus,
} from "@/renderer/settings/settings-state";
import { madeUpPlan } from "@/tests/support/made-up-plan";

const userState = ({
  isLoggedIn,
  email,
}: {
  isLoggedIn: boolean;
  email?: string | null;
}): UserState => ({
  isLoggedIn,
  currentUser: isLoggedIn ? { uid: "u1", email, plan: null } : null,
});

describe("accountLabel", () => {
  test("shows the email of a signed-in user", () => {
    expect(
      accountLabel({
        account: accountOf({
          userState: userState({ isLoggedIn: true, email: "ada@example.com" }),
        }),
      }),
    ).toBe("Account: ada@example.com");
  });

  test("says Logged In when the signed-in user has no email", () => {
    expect(
      accountLabel({
        account: accountOf({
          userState: userState({ isLoggedIn: true, email: null }),
        }),
      }),
    ).toBe("Account: Logged In");
    expect(
      accountLabel({
        account: accountOf({
          userState: userState({ isLoggedIn: true, email: "" }),
        }),
      }),
    ).toBe("Account: Logged In");
  });

  test("says Not Logged In when nobody is signed in", () => {
    expect(
      accountLabel({
        account: accountOf({ userState: userState({ isLoggedIn: false }) }),
      }),
    ).toBe("Account: Not Logged In");
  });
});

describe("accountOf", () => {
  test("is signed in only when the user state says so", () => {
    expect(
      accountOf({ userState: userState({ isLoggedIn: true, email: "a@b.c" }) })
        .kind,
    ).toBe("signed-in");
    expect(
      accountOf({ userState: userState({ isLoggedIn: false }) }).kind,
    ).toBe("signed-out");
  });

  test("a signed-in state without a user is still signed in", () => {
    const state: UserState = {
      ...userState({ isLoggedIn: true }),
      currentUser: null,
    };
    expect(accountOf({ userState: state })).toEqual({
      kind: "signed-in",
      email: undefined,
      plan: null,
    });
  });

  test("carries the signed-in user's plan, for the Credits meter", () => {
    const state: UserState = {
      isLoggedIn: true,
      currentUser: { uid: "u1", email: "a@b.c", plan: madeUpPlan() },
    };
    expect(accountOf({ userState: state })).toEqual({
      kind: "signed-in",
      email: "a@b.c",
      plan: madeUpPlan(),
    });
  });
});

describe("nextUpdateStatus", () => {
  const after = (events: UpdateEvent[]): UpdateStatus =>
    events.reduce<UpdateStatus>(
      (current, event) => nextUpdateStatus({ current, event }),
      "idle",
    );

  test("an update error shows the failed state", () => {
    expect(after(["app:update-error"])).toBe("failed");
    expect(after(["app:update-available", "app:update-error"])).toBe("failed");
  });

  test("a later check clears the failed state", () => {
    expect(after(["app:update-error", "app:update-not-available"])).toBe(
      "idle",
    );
    expect(after(["app:update-error", "app:update-downloaded"])).toBe("ready");
  });

  test("an error after a finished download keeps Update & Restart", () => {
    expect(after(["app:update-downloaded", "app:update-error"])).toBe("ready");
  });
});
