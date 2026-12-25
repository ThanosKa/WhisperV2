import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { electronMock } from "@/tests/setup/electron-mocks";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";
import {
  installFakeElectronWindows,
  windowWithView,
  type FakeElectronWindow,
} from "@/tests/support/fake-electron-window";

let created: FakeElectronWindow[];

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  created = installFakeElectronWindows();
  const windowManager = await import("@/main/window/window-manager");
  windowManager.openOverlay({
    registerShortcuts: () => undefined,
    closeAskIfEmpty: () => undefined,
  });
  windowManager.setHeaderKind("main");
  const { registerWindowIpc } = await import("@/main/window/window-ipc");
  registerWindowIpc({ dashboardUrl: "http://localhost:4321" });
});

afterEach(() => {
  vi.useRealTimers();
});

const header = (): FakeElectronWindow => {
  const [win] = created;
  if (!win) throw new Error("no header window was opened");
  return win;
};

describe("registerWindowIpc", () => {
  test("registers the window channels", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "app:open-external",
      "ask:adjust-window-height",
      "header:get-position",
      "header:move-to",
      "header:resize",
      "listen:adjust-window-height",
      "listen:is-window-visible",
      "listen:set-window-visibility",
      "recovery:hide-toast",
      "recovery:show-toast",
      "settings:get-content-protection-status",
      "settings:get-displays",
      "settings:move-to-display",
      "settings:move-window-step",
      "settings:open-personalize-page",
      "settings:show-permission-onboarding",
      "settings:toggle-content-protection",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([
      "header:notify-state",
      "plan:cancel-hide",
      "plan:hide",
      "plan:set-visible",
      "screenshot:cancel-hide",
      "screenshot:hide",
      "screenshot:show",
      "settings:adjust-window-height",
      "settings:hide",
      "settings:show",
    ]);
  });

  test("passes the window height the Ask view asks for on to the window layout", async () => {
    const fit = await fromRenderer({
      method: "handle",
      channel: "ask:adjust-window-height",
      args: [{ height: 420, menuRoom: 0 }],
    });
    vi.advanceTimersByTime(400);

    expect(fit).toEqual({ tallest: 994 });

    expect(
      windowWithView({ windows: created, view: "ask" }).getBounds().height,
    ).toBe(420);
  });

  test("passes a header drag on as the new position", async () => {
    await fromRenderer({
      method: "handle",
      channel: "header:move-to",
      args: [{ x: 412, y: 8 }],
    });

    expect(header().getBounds()).toMatchObject({ x: 412, y: 8 });
  });

  test("passes the plan tooltip hover on", () => {
    const plan = created.find((win) =>
      win.loadFile.mock.calls[0]?.[0]?.endsWith("/plan/index.html"),
    );
    if (!plan) throw new Error("no plan window was opened");
    expect(plan.isVisible()).toBe(false);

    fromRenderer({
      method: "on",
      channel: "plan:set-visible",
      args: [{ visible: true }],
    });

    expect(plan.isVisible()).toBe(true);
  });

  test("rejects a malformed payload before it reaches the window layout", async () => {
    const ask = windowWithView({ windows: created, view: "ask" });
    const before = ask.getBounds();

    await expect(
      fromRenderer({
        method: "handle",
        channel: "ask:adjust-window-height",
        args: [{ height: "tall", menuRoom: 0 }],
      }),
    ).rejects.toThrow(/ask:adjust-window-height/);
    vi.advanceTimersByTime(400);

    expect(ask.getBounds()).toEqual(before);
  });

  test("opens the dashboard's personalize page in the browser", async () => {
    await fromRenderer({
      method: "handle",
      channel: "settings:open-personalize-page",
    });

    expect(electronMock.shell.openExternal).toHaveBeenCalledWith(
      "http://localhost:4321/personalize",
    );
  });
});
