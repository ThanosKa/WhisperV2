import { describe, expect, test, vi } from "vitest";
import * as Sentry from "@sentry/electron/main";
import { stepOf } from "@/main/error-reports/steps";
import { registerHandlers } from "@/main/ipc/typed-ipc";
import { SessionIdSchema } from "@/shared/session-id";
import { fromRenderer } from "@/tests/support/from-renderer";

describe("stepOf", () => {
  test("names a step from the channel and enum values only, never typed text", () => {
    expect(
      stepOf({
        channel: "listen:change-session",
        payload: { action: "pause" },
      }),
    ).toBe("chose pause on Listen");
    expect(
      stepOf({
        channel: "recovery:handle-action",
        payload: { action: "resume", sessionId: SessionIdSchema.parse("s-1") },
      }),
    ).toBe("chose resume on recovery");
    expect(
      stepOf({
        channel: "ask:send-question",
        payload: { text: "What did Bob say about the price?" },
      }),
    ).toBe("sent an Ask question");
  });

  test("names no step for a channel that is not one", () => {
    expect(
      stepOf({ channel: "settings:get-app-version", payload: undefined }),
    ).toBeNull();
  });
});

describe("an IPC call", () => {
  test("adds its step as a breadcrumb once its payload parses", async () => {
    registerHandlers({ "ask:new-chat": () => undefined });

    await fromRenderer({ method: "handle", channel: "ask:new-chat" });

    expect(Sentry.addBreadcrumb).toHaveBeenCalledWith({
      category: "step",
      message: "started a new Ask chat",
    });
  });

  test("adds nothing when its payload is refused", async () => {
    registerHandlers({ "listen:change-session": vi.fn() });

    await expect(
      fromRenderer({
        method: "handle",
        channel: "listen:change-session",
        args: [{ action: "Delete everything" }],
      }),
    ).rejects.toThrow();

    expect(Sentry.addBreadcrumb).not.toHaveBeenCalled();
  });
});
