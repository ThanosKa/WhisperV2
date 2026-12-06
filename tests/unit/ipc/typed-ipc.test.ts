import { describe, expect, test, vi } from "vitest";
import { electronMock } from "@/tests/setup/electron-mocks";
import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";

const fakeEvent = {};

const registered = ({
  method,
  channel,
}: {
  method: "handle" | "on";
  channel: string;
}) => {
  const call = electronMock.ipcMain[method].mock.calls.find(
    ([name]) => name === channel,
  );
  const listener: unknown = call?.[1];
  if (typeof listener !== "function")
    throw new Error(`nothing registered on ${channel}`);
  return (...args: unknown[]): unknown =>
    Reflect.apply(listener, undefined, [fakeEvent, ...args]);
};

describe("registerHandlers", () => {
  test("runs an invoke handler with the parsed payload", async () => {
    const handler = vi.fn();
    registerHandlers({ "header:move-to": handler });

    await registered({ method: "handle", channel: "header:move-to" })({
      x: 412,
      y: 8,
    });

    expect(handler).toHaveBeenCalledWith({ x: 412, y: 8 });
  });

  test("resolves with what the handler returns, for a channel without a payload", async () => {
    registerHandlers({ "settings:get-app-version": () => "1.7.0" });

    await expect(
      registered({ method: "handle", channel: "settings:get-app-version" })(),
    ).resolves.toBe("1.7.0");
  });

  test("rejects a payload the schema refuses, naming the channel, without running the handler", async () => {
    const handler = vi.fn();
    registerHandlers({ "ask:adjust-window-height": handler });

    await expect(
      registered({ method: "handle", channel: "ask:adjust-window-height" })({
        winName: "ask",
      }),
    ).rejects.toThrow(/ask:adjust-window-height/);
    expect(handler).not.toHaveBeenCalled();
  });

  test("rejects a payload on a channel that takes none", async () => {
    const handler = vi.fn();
    registerHandlers({ "auth:get-current-user": handler });

    await expect(
      registered({ method: "handle", channel: "auth:get-current-user" })(
        "extra",
      ),
    ).rejects.toThrow(/auth:get-current-user/);
    expect(handler).not.toHaveBeenCalled();
  });

  test("runs a send listener with the parsed payload", () => {
    const listener = vi.fn();
    registerHandlers({ "plan:set-visible": listener });

    registered({ method: "on", channel: "plan:set-visible" })({
      visible: true,
    });

    expect(listener).toHaveBeenCalledWith({ visible: true });
  });

  test("drops a send payload the schema refuses", () => {
    const listener = vi.fn();
    registerHandlers({ "plan:set-visible": listener });

    registered({ method: "on", channel: "plan:set-visible" })({
      visible: "yes",
    });

    expect(listener).not.toHaveBeenCalled();
  });

  test("returns the map it registered", () => {
    const handlers = { "plan:hide": () => undefined };

    expect(registerHandlers(handlers)).toBe(handlers);
  });
});

describe("IpcHandlers", () => {
  test("a map that misses a channel, names an unknown one, or takes the wrong payload does not compile", () => {
    const { "plan:hide": _missing, ...withoutPlanHide } = {} as IpcHandlers;
    // @ts-expect-error plan:hide has no handler
    const missing: IpcHandlers = withoutPlanHide;
    const unknown = {
      // @ts-expect-error not a channel in src/shared/ipc-channels.ts
      "plan:hide-now": () => undefined,
    } satisfies Partial<IpcHandlers>;
    const wrongPayload = {
      // @ts-expect-error header:move-to takes { x, y }
      "header:move-to": ({ left }: { left: number }) => left,
    } satisfies Partial<IpcHandlers>;

    expect([missing, unknown, wrongPayload]).toHaveLength(3);
  });
});
