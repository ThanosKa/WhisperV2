import { describe, expect, test } from "vitest";
import type { SystemPermissions, UserState } from "@/shared/ipc-types";
import {
  HEADER_WINDOW_SIZES,
  headerKindFor,
} from "@/renderer/header/header-state";
import {
  countdownText,
  listenButtonText,
  listenStatusOf,
  planLabel,
  planPricingUrl,
  planTooltip,
} from "@/renderer/header/main-header-state";
import { allGranted, primaryButton } from "@/renderer/header/permission-state";
import { PLAN_LABELS, planOf } from "@/shared/plan";
import { madeUpPlan, madeUpProfile } from "@/tests/support/made-up-plan";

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

describe("listenStatusOf", () => {
  test("a successful change shows main's next status", () => {
    expect(
      listenStatusOf({ result: { success: true, nextStatus: "inSession" } }),
    ).toBe("inSession");
    expect(
      listenStatusOf({ result: { success: true, nextStatus: "paused" } }),
    ).toBe("paused");
    expect(
      listenStatusOf({
        result: { success: true, nextStatus: "beforeSession" },
      }),
    ).toBe("beforeSession");
  });

  test("a failed change goes back to before the session, whatever status it names", () => {
    expect(
      listenStatusOf({
        result: {
          success: false,
          nextStatus: "inSession",
          error: "STT_AUDIO_QUOTA_EXCEEDED",
        },
      }),
    ).toBe("beforeSession");
    expect(listenStatusOf({ result: { success: false } })).toBe(
      "beforeSession",
    );
  });

  test("an empty status is before the session", () => {
    expect(listenStatusOf({ result: { success: true, nextStatus: "" } })).toBe(
      "beforeSession",
    );
  });
});

describe("listenButtonText", () => {
  test("names what a click does now", () => {
    expect(listenButtonText({ status: "beforeSession" })).toBe("Listen");
    expect(listenButtonText({ status: "inSession" })).toBe("Stop");
    expect(listenButtonText({ status: "paused" })).toBe("Resume");
    expect(listenButtonText({ status: "afterSession" })).toBe("Done");
  });
});

describe("the plan button", () => {
  test("names a paid plan, offers the upgrade on Free, and stays neutral on an unread plan", () => {
    expect(planLabel({ plan: madeUpPlan({ name: "pro" }) })).toBe("Pro plan");
    expect(planLabel({ plan: madeUpPlan({ name: "pro_plus" }) })).toBe(
      "Pro Plus plan",
    );
    expect(planLabel({ plan: madeUpPlan({ name: "ultra" }) })).toBe(
      "Ultra plan",
    );
    expect(planLabel({ plan: madeUpPlan({ name: "free" }) })).toBe(
      "Upgrade to Pro",
    );
    expect(planLabel({ plan: null })).toBe("Your plan");
  });

  test("its tooltip gives the responses left today on every plan; none is unlimited", () => {
    for (const name of ["free", "pro", "pro_plus", "ultra"] as const)
      expect(planTooltip({ plan: madeUpPlan({ name }) })).toBe(
        "You have 37 of 40 responses left today.",
      );
    expect(planTooltip({ plan: null })).toBe(
      "Your plan's limits are not available.",
    );
    expect(planTooltip({ plan: madeUpPlan({ limits: null }) })).toBe(
      "Your plan's limits are not available.",
    );
  });

  test("a click opens the pricing page only on Free", () => {
    const apiBaseUrl = "http://127.0.0.1:4010";
    expect(
      planPricingUrl({ plan: madeUpPlan({ name: "free" }), apiBaseUrl }),
    ).toBe("http://127.0.0.1:4010/pricing");
    expect(planPricingUrl({ plan: null, apiBaseUrl })).toBeNull();
    expect(
      planPricingUrl({ plan: madeUpPlan({ name: "ultra" }), apiBaseUrl }),
    ).toBeNull();
  });
});

describe("the plan button when the profile is only partly readable", () => {
  const apiBaseUrl = "http://127.0.0.1:4010";

  test("a paid plan whose quota cannot be read still shows that plan, never the upgrade", () => {
    for (const name of ["pro", "pro_plus", "ultra"] as const) {
      const plan = planOf({
        profile: { ...madeUpProfile, plan: name, apiQuota: undefined },
      });
      expect(planLabel({ plan })).toBe(`${PLAN_LABELS[name]} plan`);
      expect(planPricingUrl({ plan, apiBaseUrl })).toBeNull();
      expect(planTooltip({ plan })).toBe(
        "Your plan's limits are not available.",
      );
    }
  });

  test("a plan name it cannot read shows a neutral label and opens nothing", () => {
    const plan = planOf({ profile: { ...madeUpProfile, plan: "team" } });
    expect(planLabel({ plan })).toBe("Your plan");
    expect(planPricingUrl({ plan, apiBaseUrl })).toBeNull();
  });
});

describe("countdownText", () => {
  const now = Date.parse("2026-11-29T12:00:00.000Z");

  test("counts down hours, minutes and seconds to the reset", () => {
    expect(countdownText({ resetAt: "2026-11-29T14:03:09.500Z", now })).toBe(
      "2hr:3m:9s",
    );
  });

  test("leaves out the hours under an hour", () => {
    expect(countdownText({ resetAt: "2026-11-29T12:00:45.000Z", now })).toBe(
      "0m:45s",
    );
    expect(countdownText({ resetAt: "2026-11-29T12:59:59.999Z", now })).toBe(
      "59m:59s",
    );
  });

  test("says Listen once the reset has passed, or with no reset time", () => {
    expect(countdownText({ resetAt: "2026-11-29T12:00:00.000Z", now })).toBe(
      "Listen",
    );
    expect(countdownText({ resetAt: "2026-11-29T11:00:00.000Z", now })).toBe(
      "Listen",
    );
    expect(countdownText({ resetAt: null, now })).toBe("Listen");
  });
});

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
