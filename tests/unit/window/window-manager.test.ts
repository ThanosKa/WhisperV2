import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SessionIdSchema } from "@/shared/session-id";
import { electronMock } from "@/tests/setup/electron-mocks";
import {
  installFakeElectronWindows,
  windowWithView as findWindow,
  type FakeElectronWindow,
} from "@/tests/support/fake-electron-window";

const StrandedSessionId = SessionIdSchema.parse("session-1");

describe("windowManager", () => {
  let windowManager: typeof import("@/main/window/window-manager");
  let created: FakeElectronWindow[];
  let logLines: Record<string, unknown>[];
  let shortcutRegistrations: number;

  const windowWithView = (view: string): FakeElectronWindow =>
    findWindow({ windows: created, view });
  const header = (): FakeElectronWindow => {
    const [win] = created;
    if (!win) throw new Error("no header window was opened");
    return win;
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    created = installFakeElectronWindows();

    logLines = [];
    const { logger, createLogger } = await import("@/main/logger/logger");
    const captured = createLogger({
      level: "debug",
      pretty: false,
      destination: {
        write: (line: string) => void logLines.push(JSON.parse(line)),
      },
    });
    vi.spyOn(logger, "child").mockImplementation((bindings) =>
      captured.child(bindings),
    );

    windowManager = await import("@/main/window/window-manager");
    shortcutRegistrations = 0;
    windowManager.createWindows({
      shortcuts: {
        registerShortcuts: () => {
          shortcutRegistrations++;
        },
      },
      ask: { closeIfEmpty: () => undefined },
    });
  });

  test("the header window loads its React page from the built files", () => {
    expect(header().loadFile.mock.calls).toEqual([
      [expect.stringMatching(/\/renderer\/header\/index\.html$/)],
    ]);
  });

  test("the Ask window loads its React page from the built files", () => {
    windowManager.handleHeaderStateChanged("main");

    expect(windowWithView("ask").loadFile.mock.calls).toEqual([
      [expect.stringMatching(/\/renderer\/ask\/index\.html$/)],
    ]);
  });

  test("registers the shortcuts again on each header state change", () => {
    windowManager.handleHeaderStateChanged("main");
    windowManager.handleHeaderStateChanged("permission");

    expect(shortcutRegistrations).toBe(2);
  });

  test("Show / Hide brings back a header that was hidden some other way", () => {
    header().hide();

    windowManager.windows.toggleAllVisibility({ visible: true });

    expect(header().isVisible()).toBe(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("quitting during an animation", () => {
    beforeEach(() => windowManager.handleHeaderStateChanged("main"));

    test("a window destroyed during its fade-out does not throw when the fade ends", () => {
      const listen = windowWithView("listen");
      windowManager.windows.setVisibility({ window: "listen", visible: true });
      vi.advanceTimersByTime(400);
      expect(listen.isVisible()).toBe(true);

      windowManager.windows.setVisibility({ window: "listen", visible: false });
      vi.advanceTimersByTime(50);
      listen.destroy();

      expect(() => vi.advanceTimersByTime(400)).not.toThrow();
    });

    test("a window destroyed while its height animates does not throw when the animation ends", () => {
      const listen = windowWithView("listen");
      windowManager.adjustWindowHeight({
        winName: "listen",
        targetHeight: 450,
      });
      vi.advanceTimersByTime(50);
      listen.destroy();

      expect(() => vi.advanceTimersByTime(400)).not.toThrow();
    });

    test("a window destroyed while its height animates leaves the next move free to run", () => {
      const listen = windowWithView("listen");
      windowManager.adjustWindowHeight({
        winName: "listen",
        targetHeight: 450,
      });
      vi.advanceTimersByTime(50);
      listen.destroy();
      vi.advanceTimersByTime(400);

      windowManager.resizeHeaderWindow({ width: 500, height: 60 });
      vi.advanceTimersByTime(400);

      expect(header().getBounds()).toMatchObject({ width: 500, height: 60 });
    });

    test("showing or hiding all windows after the header is destroyed does not throw", () => {
      header().destroy();

      expect(() =>
        windowManager.windows.toggleAllVisibility({ visible: false }),
      ).not.toThrow();
      expect(() =>
        windowManager.windows.toggleAllVisibility({ visible: true }),
      ).not.toThrow();
    });

    test("a window that stays open still hides when its fade-out ends", () => {
      const listen = windowWithView("listen");
      windowManager.windows.setVisibility({ window: "listen", visible: true });
      vi.advanceTimersByTime(400);

      windowManager.windows.setVisibility({ window: "listen", visible: false });
      vi.advanceTimersByTime(400);

      expect(listen.isVisible()).toBe(false);
      expect(header().webContents.send).toHaveBeenLastCalledWith(
        "listen:window-visibility",
        false,
      );
    });
  });

  describe("display changes", () => {
    test("opening the windows a second time listens to display changes only once", () => {
      windowManager.watchDisplays();
      windowManager.createWindows({
        shortcuts: { registerShortcuts: () => undefined },
        ask: { closeIfEmpty: () => undefined },
      });

      const events = electronMock.screen.on.mock.calls.map(([event]) => event);
      expect(events.toSorted()).toEqual([
        "display-metrics-changed",
        "display-removed",
      ]);
    });
  });

  describe("windows.send", () => {
    beforeEach(() => windowManager.handleHeaderStateChanged("main"));

    test("sends the event to the named window", () => {
      windowManager.windows.send({
        window: "listen",
        channel: "stt:quota-exceeded",
        args: [{ resetAt: "2026-11-29T00:00:00Z" }],
      });

      expect(windowWithView("listen").webContents.send.mock.calls).toEqual([
        ["stt:quota-exceeded", { resetAt: "2026-11-29T00:00:00Z" }],
      ]);
    });

    test("drops a send to a destroyed window and logs it at debug level", () => {
      const listen = windowWithView("listen");
      listen.destroy();

      expect(() =>
        windowManager.windows.send({
          window: "listen",
          channel: "listen:force-height-recalc",
          args: [],
        }),
      ).not.toThrow();

      expect(listen.webContents.send).not.toHaveBeenCalled();
      expect(logLines).toContainEqual(
        expect.objectContaining({
          level: 20,
          module: "WindowManager",
          window: "listen",
          channel: "listen:force-height-recalc",
          msg: "Dropped an event for a closed window",
        }),
      );
    });

    test("drops a send to a window that was never opened", () => {
      expect(() =>
        windowManager.windows.send({
          window: "screenshot",
          channel: "screenshot:data",
          args: ["IMAGE"],
        }),
      ).not.toThrow();

      expect(logLines).toContainEqual(
        expect.objectContaining({
          level: 20,
          window: "screenshot",
          msg: "Dropped an event for a closed window",
        }),
      );
    });

    test("a broadcast reaches every open window and skips a destroyed one", () => {
      const ask = windowWithView("ask");
      ask.destroy();

      windowManager.windows.broadcast({
        channel: "auth:notify-started",
        args: [],
      });

      expect(header().webContents.send).toHaveBeenCalledWith(
        "auth:notify-started",
      );
      expect(windowWithView("listen").webContents.send).toHaveBeenCalledWith(
        "auth:notify-started",
      );
      expect(ask.webContents.send).not.toHaveBeenCalled();
    });
  });

  describe("showScreenshotWindow", () => {
    test("sends the image to a new Screenshot window once, after its page has loaded", () => {
      windowManager.showScreenshotWindow({
        base64Data: "IMAGE",
        position: { x: 10, y: 20 },
      });
      const screenshotWin = created.at(-1);
      if (!screenshotWin) throw new Error("no Screenshot window was opened");
      expect(screenshotWin.webContents.send).not.toHaveBeenCalled();

      screenshotWin.webContents.emit("did-finish-load");
      vi.advanceTimersByTime(100);

      expect(screenshotWin.webContents.send.mock.calls).toEqual([
        ["screenshot:data", "IMAGE"],
      ]);
      expect(screenshotWin.isVisible()).toBe(true);
      expect(screenshotWin.getBounds()).toEqual({
        x: 10,
        y: 20,
        width: 400,
        height: 300,
      });
    });

    test("loads the React page from the built files", () => {
      windowManager.showScreenshotWindow({
        base64Data: "IMAGE",
        position: { x: 10, y: 20 },
      });

      const screenshotWin = created.at(-1);
      expect(screenshotWin?.loadFile.mock.calls).toEqual([
        [expect.stringMatching(/\/renderer\/screenshot\/index\.html$/)],
      ]);
    });

    test("opens no Screenshot window when the header window is gone", () => {
      header().destroy();
      const before = created.length;

      expect(() =>
        windowManager.showScreenshotWindow({
          base64Data: "IMAGE",
          position: { x: 10, y: 20 },
        }),
      ).not.toThrow();
      vi.advanceTimersByTime(100);

      expect(created).toHaveLength(before);
    });
  });

  describe("showRecoveryToast", () => {
    const sessionInfo = {
      id: StrandedSessionId,
      title: "Standup",
      started_at: 1_764_000_000,
    };
    const toast = (): FakeElectronWindow => {
      const win = created.at(-1);
      if (!win) throw new Error("no recovery toast window was opened");
      return win;
    };

    test("loads the React page from the built files when no dev server runs", () => {
      windowManager.showRecoveryToast({ sessionInfo });

      expect(toast().loadFile.mock.calls).toEqual([
        [expect.stringMatching(/\/renderer\/recovery-toast\/index\.html$/)],
      ]);
      expect(toast().loadURL).not.toHaveBeenCalled();
    });

    test("sends the session to a new toast window once its page has loaded, and shows it", () => {
      windowManager.showRecoveryToast({ sessionInfo });
      vi.advanceTimersByTime(1000);
      expect(toast().webContents.send).not.toHaveBeenCalled();

      toast().webContents.emit("did-finish-load");

      expect(toast().webContents.send.mock.calls).toEqual([
        ["recovery:show-toast", sessionInfo],
      ]);
      expect(toast().isVisible()).toBe(true);
      expect(toast().getBounds()).toMatchObject({ width: 270, height: 125 });
    });

    test("sends the session at once to a toast window that has loaded", () => {
      windowManager.showRecoveryToast({ sessionInfo });
      toast().webContents.emit("did-finish-load");
      const next = { ...sessionInfo, title: "Retro" };

      windowManager.showRecoveryToast({ sessionInfo: next });

      expect(toast().webContents.send.mock.calls).toEqual([
        ["recovery:show-toast", sessionInfo],
        ["recovery:show-toast", next],
      ]);
    });
  });
});

describe("windowManager with the renderer dev server", () => {
  let created: FakeElectronWindow[];

  beforeEach(() => {
    vi.stubEnv("ELECTRON_RENDERER_URL", "http://localhost:5173");
    vi.useFakeTimers();
    vi.resetModules();
    created = installFakeElectronWindows();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  test("every window loads its React page from the dev server", async () => {
    const windowManager = await import("@/main/window/window-manager");
    windowManager.createWindows({
      shortcuts: { registerShortcuts: () => undefined },
      ask: { closeIfEmpty: () => undefined },
    });
    windowManager.handleHeaderStateChanged("main");

    windowManager.showRecoveryToast({
      sessionInfo: {
        id: StrandedSessionId,
        title: "Standup",
        started_at: null,
      },
    });
    const toast = created.at(-1);

    expect(toast?.loadURL.mock.calls).toEqual([
      ["http://localhost:5173/recovery-toast/index.html"],
    ]);
    expect(toast?.loadFile).not.toHaveBeenCalled();
    expect(
      findWindow({ windows: created, view: "ask" }).loadURL.mock.calls,
    ).toEqual([["http://localhost:5173/ask/index.html"]]);
    expect(created.every((win) => win.loadFile.mock.calls.length === 0)).toBe(
      true,
    );
    expect(
      findWindow({ windows: created, view: "listen" }).loadURL.mock.calls,
    ).toEqual([["http://localhost:5173/listen/index.html"]]);
  });
});
