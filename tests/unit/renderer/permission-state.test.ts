import { describe, expect, test } from "vitest";
import type { SystemPermissions } from "@/shared/ipc-types";
import { allGranted, primaryButton } from "@/renderer/header/permission-state";

const granted: SystemPermissions = {
  microphone: "granted",
  screen: "granted",
  needsSetup: false,
};

describe("the permission setup", () => {
  test("is done when both microphone and screen recording are granted", () => {
    expect(allGranted({ microphone: "granted", screen: "granted" })).toBe(true);
    expect(allGranted({ microphone: "granted", screen: "denied" })).toBe(false);
    expect(allGranted({ microphone: "unknown", screen: "granted" })).toBe(
      false,
    );
  });

  test("the first step has Next", () => {
    expect(
      primaryButton({
        step: "permissions",
        isLoggedIn: true,
        allGranted: false,
      }),
    ).toEqual({
      label: "Next",
      disabled: false,
      action: "next",
    });
    expect(
      primaryButton({
        step: "permissions",
        isLoggedIn: false,
        allGranted: true,
      }),
    ).toEqual({
      label: "Next",
      disabled: false,
      action: "next",
    });
  });

  test("the commands step asks a signed-out user to log in", () => {
    expect(
      primaryButton({ step: "commands", isLoggedIn: false, allGranted: false }),
    ).toEqual({
      label: "Login",
      disabled: false,
      action: "login",
    });
    expect(
      primaryButton({ step: "commands", isLoggedIn: false, allGranted: true }),
    ).toEqual({
      label: "Login",
      disabled: false,
      action: "login",
    });
  });

  test("the commands step continues a signed-in user once everything is granted", () => {
    expect(
      primaryButton({ step: "commands", isLoggedIn: true, allGranted: true }),
    ).toEqual({
      label: "Continue",
      disabled: false,
      action: "continue",
    });
    expect(
      primaryButton({ step: "commands", isLoggedIn: true, allGranted: false }),
    ).toEqual({
      label: "Continue",
      disabled: true,
      action: "continue",
    });
  });
});
