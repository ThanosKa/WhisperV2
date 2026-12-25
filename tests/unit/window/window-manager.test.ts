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
    windowManager.openOverlay({
      registerShortcuts: () => {
        shortcutRegistrations++;
      },
      closeAskIfEmpty: () => undefined,
    });
  });

  test("the header window loads its React page from the built files", () => {
    expect(header().loadFile.mock.calls).toEqual([
      [expect.stringMatching(/\/renderer\/header\/index\.html$/)],
    ]);
  });

  test("the Ask window loads its React page from the built files", () => {
    windowManager.setHeaderKind("main");

    expect(windowWithView("ask").loadFile.mock.calls).toEqual([
      [expect.stringMatching(/\/renderer\/ask\/index\.html$/)],
    ]);
  });

  test("registers the shortcuts again on each header state change", () => {
    windowManager.setHeaderKind("main");
    windowManager.setHeaderKind("permission");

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
    beforeEach(() => windowManager.setHeaderKind("main"));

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

    test("a panel destroyed while it slides to make room does not throw when the slide ends", () => {
      const ask = windowWithView("ask");
      windowManager.windows.setVisibility({ window: "ask", visible: true });
      vi.advanceTimersByTime(400);
      windowManager.windows.setVisibility({ window: "listen", visible: true });
      vi.advanceTimersByTime(50);
      ask.destroy();

      expect(() => vi.advanceTimersByTime(400)).not.toThrow();
    });

    test("a panel destroyed while it slides to make room leaves the next move free to run", () => {
      const ask = windowWithView("ask");
      windowManager.windows.setVisibility({ window: "ask", visible: true });
      vi.advanceTimersByTime(400);
      windowManager.windows.setVisibility({ window: "listen", visible: true });
      vi.advanceTimersByTime(50);
      ask.destroy();
      vi.advanceTimersByTime(400);

      windowManager.resizeHeader({ width: 500, height: 60 });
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

  describe("moving and sizing the windows", () => {
    beforeEach(() => {
      windowManager.setHeaderKind("main");
      windowManager.windows.setVisibility({ window: "listen", visible: true });
      vi.advanceTimersByTime(400);
    });

    test("an arrow-key step moves the header and the open panel at once, with no animation", () => {
      const headerBefore = header().getBounds();
      const listenBefore = windowWithView("listen").getBounds();

      windowManager.windows.moveStep({ direction: "down" });

      expect(header().getBounds()).toEqual({
        ...headerBefore,
        y: headerBefore.y + 80,
      });
      expect(windowWithView("listen").getBounds()).toEqual({
        ...listenBefore,
        y: listenBefore.y + 80,
      });
      expect(vi.getTimerCount()).toBe(0);
    });

    test("an edge snap moves the header and the open panel at once, with no animation", () => {
      const listenBefore = windowWithView("listen").getBounds();

      windowManager.windows.moveToEdge({ direction: "right" });

      const headerFrame = header().getBounds();
      const listenFrame = windowWithView("listen").getBounds();
      expect(headerFrame.x + headerFrame.width).toBe(1920);
      expect(listenFrame).not.toEqual(listenBefore);
      expect(vi.getTimerCount()).toBe(0);
      vi.advanceTimersByTime(400);
      expect(windowWithView("listen").getBounds()).toEqual(listenFrame);
    });

    test("fitting a panel's height sets it at once and leaves the window fixed-size", () => {
      const listen = windowWithView("listen");

      windowManager.fitPanelHeight({
        panel: "listen",
        height: 450,
        menuRoom: 0,
      });

      expect(listen.getBounds().height).toBe(450);
      expect(listen.isResizable()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    });

    test("fitting a panel's height right after it opens is not undone by the opening", () => {
      windowManager.windows.setVisibility({ window: "ask", visible: true });

      windowManager.fitPanelHeight({ panel: "ask", height: 450, menuRoom: 0 });
      vi.advanceTimersByTime(400);

      expect(windowWithView("ask").getBounds().height).toBe(450);
    });

    test("a panel opens in place and fades in over 150 ms", () => {
      const ask = windowWithView("ask");

      windowManager.windows.setVisibility({ window: "ask", visible: true });
      const opened = ask.getBounds();

      expect(ask.isVisible()).toBe(true);
      expect(ask.getOpacity()).toBe(0);
      vi.advanceTimersByTime(152);
      expect(ask.getOpacity()).toBe(1);
      expect(ask.getBounds()).toEqual(opened);
    });

    test("the other open panel still slides over 200 ms to make room", () => {
      const listen = windowWithView("listen");
      const before = listen.getBounds();

      windowManager.windows.setVisibility({ window: "ask", visible: true });
      vi.advanceTimersByTime(16);
      const midway = listen.getBounds();
      vi.advanceTimersByTime(184);
      const landed = listen.getBounds();
      vi.advanceTimersByTime(400);

      expect(landed).not.toEqual(before);
      expect(midway).not.toEqual(before);
      expect(midway).not.toEqual(landed);
      expect(listen.getBounds()).toEqual(landed);
    });
  });

  describe("display changes", () => {
    test("opening the windows a second time listens to display changes only once", () => {
      windowManager.followDisplays();
      windowManager.openOverlay({
        registerShortcuts: () => undefined,
        closeAskIfEmpty: () => undefined,
      });

      const events = electronMock.screen.on.mock.calls.map(([event]) => event);
      expect(events.toSorted()).toEqual([
        "display-metrics-changed",
        "display-removed",
      ]);
    });
  });

  describe("windows.send", () => {
    beforeEach(() => windowManager.setHeaderKind("main"));

    test("sends the event to the named window", () => {
      windowManager.windows.send({
        window: "listen",
        channel: "listen:analysis-failed",
        args: ["out_of_credits"],
      });

      expect(windowWithView("listen").webContents.send.mock.calls).toEqual([
        ["listen:analysis-failed", "out_of_credits"],
      ]);
    });

    test("drops a send to a destroyed window and logs it at debug level", () => {
      const listen = windowWithView("listen");
      listen.destroy();

      expect(() =>
        windowManager.windows.send({
          window: "listen",
          channel: "listen:analysis-failed",
          args: ["out_of_credits"],
        }),
      ).not.toThrow();

      expect(listen.webContents.send).not.toHaveBeenCalled();
      expect(logLines).toContainEqual(
        expect.objectContaining({
          level: 20,
          module: "WindowManager",
          window: "listen",
          channel: "listen:analysis-failed",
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

  describe("showScreenshot", () => {
    test("sends the image to a new Screenshot window once, after its page has loaded", () => {
      windowManager.showScreenshot({
        image: "IMAGE",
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
      windowManager.showScreenshot({
        image: "IMAGE",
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
        windowManager.showScreenshot({
          image: "IMAGE",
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
      windowManager.showRecoveryToast({ session: sessionInfo });

      expect(toast().loadFile.mock.calls).toEqual([
        [expect.stringMatching(/\/renderer\/recovery-toast\/index\.html$/)],
      ]);
      expect(toast().loadURL).not.toHaveBeenCalled();
    });

    test("sends the session to a new toast window once its page has loaded, and shows it", () => {
      windowManager.showRecoveryToast({ session: sessionInfo });
      vi.advanceTimersByTime(1000);
      expect(toast().webContents.send).not.toHaveBeenCalled();

      toast().webContents.emit("did-finish-load");

      expect(toast().webContents.send.mock.calls).toEqual([
        ["recovery:show-toast", sessionInfo],
      ]);
      expect(toast().isVisible()).toBe(true);
      expect(toast().getBounds()).toMatchObject({ width: 270, height: 125 });
    });

    test("shows nothing when the offer is withdrawn before the page has loaded", () => {
      windowManager.showRecoveryToast({ session: sessionInfo });

      windowManager.windows.hideRecoveryToast();
      toast().webContents.emit("did-finish-load");

      expect(toast().webContents.send).not.toHaveBeenCalled();
      expect(toast().isVisible()).toBe(false);
    });

    test("hides the toast when Listen withdraws its offer", () => {
      windowManager.showRecoveryToast({ session: sessionInfo });
      toast().webContents.emit("did-finish-load");

      windowManager.windows.hideRecoveryToast();

      expect(toast().isVisible()).toBe(false);
    });

    test("sends the session at once to a toast window that has loaded", () => {
      windowManager.showRecoveryToast({ session: sessionInfo });
      toast().webContents.emit("did-finish-load");
      const next = { ...sessionInfo, title: "Retro" };

      windowManager.showRecoveryToast({ session: next });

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
    windowManager.openOverlay({
      registerShortcuts: () => undefined,
      closeAskIfEmpty: () => undefined,
    });
    windowManager.setHeaderKind("main");

    windowManager.showRecoveryToast({
      session: {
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
