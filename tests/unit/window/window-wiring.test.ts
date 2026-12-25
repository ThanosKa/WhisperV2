import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BrowserWindowMock } from "@/tests/setup/electron-mocks";
import {
  installFakeElectronWindows,
  windowWithView,
  type FakeElectronWindow,
} from "@/tests/support/fake-electron-window";

describe("window wiring", () => {
  let windowManager: typeof import("@/main/window/window-manager");
  let created: FakeElectronWindow[];
  let shortcutRegistrations: number;
  let askCloseRequests: number;

  const view = (name: string) =>
    windowWithView({ windows: created, view: name });
  const header = (): FakeElectronWindow => view("header");

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    created = installFakeElectronWindows();
    shortcutRegistrations = 0;
    askCloseRequests = 0;
    windowManager = await import("@/main/window/window-manager");
    windowManager.openOverlay({
      registerShortcuts: () => {
        shortcutRegistrations += 1;
      },
      closeAskIfEmpty: () => {
        askCloseRequests += 1;
      },
    });
    windowManager.setHeaderKind("main");
    shortcutRegistrations = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    BrowserWindowMock.getFocusedWindow.mockImplementation(() => null);
  });

  test("the header page being ready registers the shortcuts", () => {
    header().webContents.emit("dom-ready");

    expect(shortcutRegistrations).toBe(1);
  });

  test("Ask closes when it loses focus to another app", () => {
    view("ask").emit("blur");

    expect(askCloseRequests).toBe(1);
  });

  test("Ask stays when it loses focus to one of our windows", () => {
    BrowserWindowMock.getFocusedWindow.mockImplementation(() => header());

    view("ask").emit("blur");

    expect(askCloseRequests).toBe(0);
  });

  test("a header moved by hand pulls the open windows along at once", () => {
    windowManager.windows.setVisibility({ window: "listen", visible: true });
    vi.advanceTimersByTime(400);
    const before = view("listen").getBounds();

    header().setPosition(header().getBounds().x + 100, header().getBounds().y);
    header().emit("moved");

    expect(view("listen").getBounds().x).toBe(before.x + 100);
  });

  test("a header moved while an animation runs leaves the windows to it", () => {
    windowManager.windows.setVisibility({ window: "ask", visible: true });
    vi.advanceTimersByTime(400);
    windowManager.windows.setVisibility({ window: "listen", visible: true });
    vi.advanceTimersByTime(100);
    const during = view("ask").getBounds();

    header().setPosition(header().getBounds().x + 100, header().getBounds().y);
    header().emit("moved");

    expect(view("ask").getBounds()).toEqual(during);
  });

  test("a window fading out lets clicks through until it is shown again", () => {
    const setVisible = (visible: boolean) =>
      windowManager.windows.setVisibility({ window: "listen", visible });
    setVisible(true);
    vi.advanceTimersByTime(400);

    setVisible(false);
    vi.advanceTimersByTime(40);
    expect(view("listen").setIgnoreMouseEvents).toHaveBeenLastCalledWith(true, {
      forward: true,
    });

    setVisible(true);
    expect(view("listen").setIgnoreMouseEvents).toHaveBeenLastCalledWith(false);
  });

  test("leaving the main header state closes every window but the header", () => {
    windowManager.setHeaderKind("permission");

    expect(created.filter((win) => !win.isDestroyed())).toEqual([header()]);
    expect(windowManager.windows.openWindowNames()).toEqual(["header"]);
  });

  test("content protection covers every window, and windows opened later", () => {
    expect(windowManager.contentProtection.isOn()).toBe(true);

    expect(windowManager.contentProtection.toggle()).toBe(false);
    windowManager.showScreenshot({ image: "IMAGE" });

    for (const win of created) {
      expect(win.setContentProtection).toHaveBeenLastCalledWith(false);
    }
    expect(windowManager.contentProtection.isOn()).toBe(false);
  });

  test("the app is on the header's display while Ask is hidden", () => {
    expect(windowManager.windows.appDisplayId()).toBe(1);
  });

  test("focusing the app focuses the header", () => {
    expect(windowManager.windows.focusApp()).toBe(true);

    expect(header().focus).toHaveBeenCalled();
  });

  test("focusing a closed window reports it", () => {
    expect(windowManager.windows.focus({ window: "screenshot" })).toBe(false);
  });

  test("passes clicks through a window while asked to", () => {
    windowManager.windows.setIgnoreMouseEvents({
      window: "header",
      ignore: true,
    });

    expect(header().setIgnoreMouseEvents).toHaveBeenCalledWith(true, {
      forward: true,
    });
  });

  test("loads and reloads a window's page", () => {
    windowManager.windows.loadUrl({ window: "header", url: "app://x" });
    windowManager.windows.reload({ window: "header" });

    expect(header().webContents.loadURL).toHaveBeenCalledWith("app://x");
    expect(header().webContents.reloadIgnoringCache).toHaveBeenCalled();
  });

  test("destroying all closes every window", () => {
    windowManager.windows.destroyAll();

    expect(created.every((win) => win.isDestroyed())).toBe(true);
    expect(windowManager.windows.openWindowNames()).toEqual([]);
  });

  test("reports which windows are open and shown", () => {
    windowManager.windows.setVisibility({ window: "ask", visible: true });

    expect(windowManager.windows.isOpen({ window: "ask" })).toBe(true);
    expect(windowManager.windows.isVisible({ window: "ask" })).toBe(true);
    expect(windowManager.windows.isVisible({ window: "listen" })).toBe(false);
    expect(windowManager.windows.isOpen({ window: "screenshot" })).toBe(false);
  });
});
