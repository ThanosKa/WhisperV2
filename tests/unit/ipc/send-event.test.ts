import { describe, expect, test, vi } from "vitest";
import { sendEvent } from "@/main/ipc/send-event";

const fakeWebContents = () => ({ send: vi.fn() });

describe("sendEvent", () => {
  test("sends the payload as the event argument the renderer listener receives", () => {
    const webContents = fakeWebContents();

    sendEvent({
      webContents,
      channel: "stt:quota-exceeded",
      args: [{ resetAt: "2026-11-29T00:00:00Z" }],
    });

    expect(webContents.send).toHaveBeenCalledWith("stt:quota-exceeded", {
      resetAt: "2026-11-29T00:00:00Z",
    });
  });

  test("sends no argument for an event without a payload", () => {
    const webContents = fakeWebContents();

    sendEvent({ webContents, channel: "listen:force-height-recalc", args: [] });

    expect(webContents.send.mock.calls).toEqual([
      ["listen:force-height-recalc"],
    ]);
  });
});
