import { describe, expect, test } from "vitest";
import type { SystemPermissions, UserState } from "@/shared/ipc-types";
import {
  HEADER_WINDOW_SIZES,
  headerKindFor,
} from "@/renderer/header/header-state";

const userState = ({ isLoggedIn }: { isLoggedIn: boolean }): UserState => ({
  isLoggedIn,
  currentUser: isLoggedIn ? { uid: "u1", plan: null } : null,
});

const granted: SystemPermissions = {
  microphone: "granted",
  screen: "granted",
  needsSetup: false,
};

const notGranted: SystemPermissions = {
  microphone: "not-determined",
  screen: "granted",
  needsSetup: true,
};

describe("headerKindFor", () => {
  test("a signed-out user gets the sign-in header, whatever the permissions", () => {
    expect(
      headerKindFor({
        userState: userState({ isLoggedIn: false }),
        permissions: { kind: "checked", permissions: granted },
      }),
    ).toBe("auth");
    expect(
      headerKindFor({
        userState: userState({ isLoggedIn: false }),
        permissions: { kind: "failed" },
      }),
    ).toBe("auth");
  });

  test("a signed-in user with nothing to set up gets the main header", () => {
    expect(
      headerKindFor({
        userState: userState({ isLoggedIn: true }),
        permissions: { kind: "checked", permissions: granted },
      }),
    ).toBe("main");
  });

  test("a signed-in user with permissions to set up gets the permission setup", () => {
    expect(
      headerKindFor({
        userState: userState({ isLoggedIn: true }),
        permissions: { kind: "checked", permissions: notGranted },
      }),
    ).toBe("permission");
  });

  test("a failed permission check shows the permission setup", () => {
    expect(
      headerKindFor({
        userState: userState({ isLoggedIn: true }),
        permissions: { kind: "failed" },
      }),
    ).toBe("permission");
  });
});

describe("HEADER_WINDOW_SIZES", () => {
  test("are the window sizes: main 600x50, sign-in 260x50, permission setup 950x750", () => {
    expect(HEADER_WINDOW_SIZES).toEqual({
      main: { width: 600, height: 50 },
      auth: { width: 260, height: 50 },
      permission: { width: 950, height: 750 },
    });
  });
});
