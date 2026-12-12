import { describe, expect, test } from "vitest";
import type { SystemPermissions } from "@/shared/ipc-types";
import {
  allGranted,
  permissionRowState,
  permissionRowView,
  primaryButton,
  type Grants,
} from "@/renderer/header/permission-state";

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

describe("a permission row", () => {
  const rowState = ({
    permission,
    grants,
    requesting = false,
  }: {
    permission: "microphone" | "screen";
    grants: Partial<Grants>;
    requesting?: boolean;
  }) =>
    permissionRowState({
      permission,
      grants: { microphone: "not-determined", screen: "denied", ...grants },
      requesting,
    });

  test("a microphone not asked yet offers Request...", () => {
    const state = rowState({ permission: "microphone", grants: {} });

    expect(state).toBe("not-asked");
    expect(permissionRowView({ permission: "microphone", state })).toEqual({
      mark: "pending",
      description: "Let Whisper hear audio for transcription.",
      button: { label: "Request...", action: "request" },
    });
  });

  test("a microphone prompt on screen shows a spinner and disables its button", () => {
    const state = rowState({
      permission: "microphone",
      grants: {},
      requesting: true,
    });

    expect(state).toBe("requesting");
    expect(permissionRowView({ permission: "microphone", state })).toEqual({
      mark: "running",
      description: "Let Whisper hear audio for transcription.",
      button: { label: "Request...", action: null },
    });
  });

  test.each(["denied", "restricted"] as const)(
    "a %s microphone says so and opens its System Settings pane, since macOS asks once",
    (microphone) => {
      const state = rowState({
        permission: "microphone",
        grants: { microphone },
      });

      expect(state).toBe("denied");
      expect(permissionRowView({ permission: "microphone", state })).toEqual({
        mark: "error",
        description:
          "Access denied. macOS asks only once: turn it on in System Settings.",
        button: { label: "Open", action: "open" },
      });
    },
  );

  test("a screen that reads denied is not asked yet: Electron reads the screen only as granted or denied", () => {
    const state = rowState({
      permission: "screen",
      grants: { screen: "denied" },
    });

    expect(state).toBe("not-asked");
    expect(permissionRowView({ permission: "screen", state })).toEqual({
      mark: "pending",
      description: "Let Whisper see your screen content.",
      button: { label: "Open", action: "open" },
    });
  });

  test("a granted permission is done, whatever else is pending", () => {
    const state = rowState({
      permission: "microphone",
      grants: { microphone: "granted" },
      requesting: true,
    });

    expect(state).toBe("granted");
    expect(permissionRowView({ permission: "microphone", state })).toEqual({
      mark: "done",
      description: "Let Whisper hear audio for transcription.",
      button: { label: "Granted", action: null },
    });
  });
});
