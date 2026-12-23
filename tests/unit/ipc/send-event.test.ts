import { describe, expect, test, vi } from "vitest";
import { sendEvent } from "@/main/ipc/send-event";

const fakeWebContents = () => ({ send: vi.fn() });

describe("sendEvent", () => {
  test("sends the payload as the event argument the renderer listener receives", () => {
    const webContents = fakeWebContents();

    sendEvent({
      webContents,
      channel: "listen:analysis-failed",
      args: ["out_of_credits"],
    });

    expect(webContents.send).toHaveBeenCalledWith(
      "listen:analysis-failed",
      "out_of_credits",
    );
  });

  test("sends no argument for an event without a payload", () => {
    const webContents = fakeWebContents();

    sendEvent({
      webContents,
      channel: "settings:show-permission-onboarding",
      args: [],
    });

    expect(webContents.send.mock.calls).toEqual([
      ["settings:show-permission-onboarding"],
    ]);
  });
});
