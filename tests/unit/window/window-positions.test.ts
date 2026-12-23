import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SessionIdSchema } from "@/shared/session-id";
import { electronMock } from "@/tests/setup/electron-mocks";
import {
  installFakeElectronWindows,
  viewOf,
  type FakeElectronWindow,
} from "@/tests/support/fake-electron-window";

const StrandedSessionId = SessionIdSchema.parse("session-1");

type Rectangle = { x: number; y: number; width: number; height: number };
type Display = { id: number; bounds: Rectangle; workArea: Rectangle };

const PRIMARY: Display = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 25, width: 1920, height: 1055 },
};
const SHORT_RIGHT: Display = {
  id: 2,
  bounds: { x: 1920, y: 0, width: 1280, height: 700 },
  workArea: { x: 1920, y: 0, width: 1280, height: 700 },
};
const SHORT_LAPTOP: Display = {
  id: 3,
  bounds: { x: 0, y: 0, width: 1366, height: 768 },
  workArea: { x: 0, y: 0, width: 1366, height: 728 },
};
const EVEN_ROOM: Display = {
  id: 4,
  bounds: { x: 0, y: 0, width: 1366, height: 768 },
  workArea: { x: 0, y: 0, width: 1366, height: 727 },
};
const STACKED_ABOVE: Display = {
  id: 5,
  bounds: { x: 0, y: -1080, width: 1920, height: 1080 },
  workArea: { x: 0, y: -1080, width: 1920, height: 1080 },
};

const contains = (r: Rectangle, p: { x: number; y: number }) =>
  p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height;

const distance = (r: Rectangle, p: { x: number; y: number }) => {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.width));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.height));
  return dx * dx + dy * dy;
};

let displays: Display[] = [];

function useDisplays(next: Display[]) {
  displays = next;
  electronMock.screen.getAllDisplays.mockImplementation(() => displays);
  electronMock.screen.getPrimaryDisplay.mockImplementation(() => displays[0]);
  electronMock.screen.getDisplayNearestPoint.mockImplementation(
    (point: { x: number; y: number }) =>
      displays.find((d) => contains(d.bounds, point)) ??
      [...displays].sort(
        (a, b) => distance(a.bounds, point) - distance(b.bounds, point),
      )[0],
  );
}

function emitDisplayEvent(event: string, ...args: unknown[]) {
  for (const [name, listener] of electronMock.screen.on.mock.calls) {
    if (name === event) listener({}, ...args);
  }
}

const RECORDED = [
  "show",
  "showInactive",
  "hide",
  "setBounds",
  "setPosition",
  "setOpacity",
  "setAlwaysOnTop",
  "moveTop",
] as const;

describe("window positions, sizes, show order and animation timing", () => {
  let windowManager: typeof import("@/main/window/window-manager");
  let created: FakeElectronWindow[];
  let timeline: { win: FakeElectronWindow; at: number; line: string }[];
  let t0: number;
  let built: { win: FakeElectronWindow; options: object }[];

  const nameOf = (win: FakeElectronWindow) => viewOf(win) ?? "?";
  const win = (view: string): FakeElectronWindow => {
    const found = created.find((w) => viewOf(w) === view);
    if (!found) throw new Error(`no ${view} window`);
    return found;
  };

  const record = (target: FakeElectronWindow) => {
    for (const method of RECORDED) {
      const original = target[method] as (...args: unknown[]) => unknown;
      Object.assign(target, {
        [method]: (...args: unknown[]) => {
          timeline.push({
            win: target,
            at: Date.now() - t0,
            line: `${method}(${args.map((a) => JSON.stringify(a)).join(",")})`,
          });
          return original(...args);
        },
      });
    }
  };

  const takeTimeline = (): string[] => {
    const lines = timeline.map(
      ({ win: w, at, line }) => `${at}ms ${nameOf(w)}.${line}`,
    );
    timeline = [];
    t0 = Date.now();
    return lines;
  };

  const state = () =>
    Object.fromEntries(
      created
        .filter((w) => !w.isDestroyed())
        .map((w) => [
          nameOf(w),
          `${w.isVisible() ? "shown" : "hidden"} ${JSON.stringify(w.getBounds())} opacity=${w.getOpacity()}`,
        ]),
    );

  const headerEvents = () =>
    win("header").webContents.send.mock.calls.map((call) =>
      JSON.stringify(call),
    );

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    timeline = [];
    built = [];
    t0 = Date.now();
    created = installFakeElectronWindows({
      onCreate: ({ win: made, options }) => {
        record(made);
        built.push({ win: made, options });
      },
    });
    useDisplays([PRIMARY]);
    windowManager = await import("@/main/window/window-manager");
    windowManager.followDisplays();
    windowManager.openOverlay({
      registerShortcuts: () => undefined,
      closeAskIfEmpty: () => undefined,
    });
    windowManager.setHeaderKind("main");
    for (const w of created) w.webContents.emit("did-finish-load");
    vi.advanceTimersByTime(1000);
    takeTimeline();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const showBoth = () => {
    windowManager.windows.setVisibility({ window: "listen", visible: true });
    windowManager.windows.setVisibility({ window: "ask", visible: true });
    vi.advanceTimersByTime(400);
  };

  test("each window is built with the same options", () => {
    windowManager.showScreenshot({
      image: "IMAGE",
      position: { x: 30, y: 40 },
    });
    windowManager.showRecoveryToast({
      session: {
        id: StrandedSessionId,
        title: "Standup",
        started_at: null,
      },
    });
    const options = built.map(({ win: made, options: raw }) => {
      const { parent, webPreferences, ...rest } = raw as {
        parent?: FakeElectronWindow;
        webPreferences: { preload: string; additionalArguments: string[] };
      };
      return {
        view: nameOf(made),
        ...rest,
        parent: parent ? nameOf(parent) : null,
        webPreferences: {
          ...webPreferences,
          preload: path.basename(webPreferences.preload),
          additionalArguments: webPreferences.additionalArguments.length,
        },
      };
    });
    expect(options).toMatchSnapshot();
    expect(state()).toMatchSnapshot();
  });

  test("Listen fades and slides in, then out", () => {
    windowManager.windows.setVisibility({ window: "listen", visible: true });
    vi.advanceTimersByTime(400);
    windowManager.windows.setVisibility({ window: "listen", visible: false });
    vi.advanceTimersByTime(400);
    expect(takeTimeline()).toMatchSnapshot();
    expect(headerEvents()).toMatchSnapshot();
  });

  test("Ask alone, then both, then Listen hides while Ask stays", () => {
    windowManager.windows.setVisibility({ window: "ask", visible: true });
    vi.advanceTimersByTime(400);
    const askAlone = state();
    windowManager.windows.setVisibility({ window: "listen", visible: true });
    vi.advanceTimersByTime(400);
    const both = state();
    windowManager.windows.setVisibility({ window: "listen", visible: false });
    vi.advanceTimersByTime(400);
    expect({ askAlone, both, askStays: state() }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("Listen and Ask open above a header near the bottom of the screen", () => {
    windowManager.dragHeaderTo({ x: 200, y: 900 });
    showBoth();
    expect(state()).toMatchSnapshot();
  });

  test("on a short screen Listen and Ask go where there is more room", () => {
    useDisplays([SHORT_RIGHT]);
    windowManager.dragHeaderTo({ x: 1950, y: 100 });
    showBoth();
    const nearTop = state();
    windowManager.dragHeaderTo({ x: 3000, y: 600 });
    vi.advanceTimersByTime(400);
    windowManager.windows.setVisibility({ window: "ask", visible: false });
    vi.advanceTimersByTime(400);
    windowManager.windows.setVisibility({ window: "ask", visible: true });
    vi.advanceTimersByTime(400);
    expect({ nearTop, nearBottomRight: state() }).toMatchSnapshot();
  });

  test("with too little room above and below, Listen opens on the roomier side, above on a tie", () => {
    const listenTopFor = (header: { x: number; y: number }) => {
      windowManager.dragHeaderTo({ x: header.x, y: header.y });
      windowManager.windows.setVisibility({ window: "listen", visible: true });
      vi.advanceTimersByTime(400);
      const top = win("listen").getBounds().y;
      windowManager.windows.setVisibility({ window: "listen", visible: false });
      vi.advanceTimersByTime(400);
      return top;
    };
    useDisplays([SHORT_LAPTOP]);
    const centered = Object.fromEntries(
      [281, 282, 345, 380, 399, 400, 401].map((y) => [
        y,
        listenTopFor({ x: 506, y }),
      ]),
    );
    const atTheEdges = {
      left: listenTopFor({ x: 10, y: 380 }),
      right: listenTopFor({ x: 1003, y: 380 }),
    };
    useDisplays([EVEN_ROOM]);
    const tie = listenTopFor({ x: 506, y: 340 });
    expect({ centered, atTheEdges, tie }).toEqual({
      centered: {
        281: 336,
        282: 337,
        345: 87,
        380: 122,
        399: 141,
        400: 142,
        401: 143,
      },
      atTheEdges: { left: 122, right: 122 },
      tie: 82,
    });
  });

  test("Settings shows at once under the header and hides 200 ms later", () => {
    windowManager.showSettings();
    windowManager.hidePopoverSoon("settings");
    vi.advanceTimersByTime(199);
    const beforeHide = state().settings;
    vi.advanceTimersByTime(1);
    windowManager.showSettings();
    windowManager.hidePopoverSoon("settings");
    windowManager.showSettings();
    vi.advanceTimersByTime(400);
    expect({ beforeHide, end: state().settings }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("a popover brought back while it fades out stays", () => {
    windowManager.showSettings();
    vi.advanceTimersByTime(400);
    windowManager.hidePopoverSoon("settings");
    vi.advanceTimersByTime(280);
    windowManager.showSettings();
    vi.advanceTimersByTime(400);
    expect(state().settings).toMatch(/^shown .*opacity=1$/);

    windowManager.showPlan();
    vi.advanceTimersByTime(400);
    windowManager.hidePopoverSoon("plan");
    vi.advanceTimersByTime(280);
    windowManager.keepPopover("plan");
    vi.advanceTimersByTime(400);
    expect(state().plan).toMatch(/^shown .*opacity=1$/);
  });

  test("Settings takes its content's height", () => {
    windowManager.showSettings();
    windowManager.fitSettingsHeight({ height: 460 });
    vi.advanceTimersByTime(400);
    expect(state().settings).toContain('"height":460');
  });

  test("Plan shows under the header and hides 200 ms later unless cancelled", () => {
    windowManager.dragHeaderTo({ x: 1800, y: 1040 });
    windowManager.showPlan();
    windowManager.hidePopoverSoon("plan");
    windowManager.keepPopover("plan");
    vi.advanceTimersByTime(400);
    const kept = state().plan;
    windowManager.hidePopoverSoon("plan");
    vi.advanceTimersByTime(400);
    expect({ kept, end: state().plan }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("Screenshot opens where asked and hides 200 ms later unless cancelled", () => {
    windowManager.showScreenshot({
      image: "IMAGE",
      position: { x: 30, y: 40 },
    });
    vi.advanceTimersByTime(100);
    windowManager.hidePopoverSoon("screenshot");
    windowManager.keepPopover("screenshot");
    vi.advanceTimersByTime(400);
    windowManager.showScreenshot({
      image: "IMAGE2",
      position: { x: 60, y: 70 },
    });
    windowManager.hidePopoverSoon("screenshot");
    vi.advanceTimersByTime(400);
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("arrow keys move the header a step and the open windows follow", () => {
    showBoth();
    takeTimeline();
    for (const direction of ["left", "down", "right", "up"] as const) {
      windowManager.stepHeader(direction);
      vi.advanceTimersByTime(400);
    }
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("a step never leaves the screen", () => {
    for (let i = 0; i < 15; i++) {
      windowManager.stepHeader("left");
      vi.advanceTimersByTime(400);
      windowManager.stepHeader("up");
      vi.advanceTimersByTime(400);
    }
    expect(state().header).toMatchSnapshot();
  });

  test("edge snaps move the header to each edge and the windows follow", () => {
    showBoth();
    const ends: Record<string, unknown> = {};
    for (const direction of ["left", "right", "up", "down"] as const) {
      windowManager.windows.moveToEdge({ direction });
      vi.advanceTimersByTime(400);
      ends[direction] = state();
    }
    expect(ends).toMatchSnapshot();
  });

  test("the header resizes around its center and stays on screen", () => {
    showBoth();
    takeTimeline();
    windowManager.resizeHeader({ width: 500, height: 60 });
    vi.advanceTimersByTime(400);
    windowManager.dragHeaderTo({ x: 1700, y: 30 });
    windowManager.resizeHeader({ width: 700, height: 47 });
    vi.advanceTimersByTime(400);
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("a resize while another window animates still applies", () => {
    windowManager.windows.setVisibility({ window: "ask", visible: true });
    vi.advanceTimersByTime(400);
    windowManager.windows.setVisibility({ window: "listen", visible: true });
    vi.advanceTimersByTime(100);
    windowManager.resizeHeader({ width: 500, height: 60 });
    vi.advanceTimersByTime(400);
    expect(state().header).toMatchSnapshot();
  });

  test("a resize while the header slides keeps where it was going", () => {
    useDisplays([PRIMARY, SHORT_RIGHT]);
    windowManager.moveHeaderToDisplay(2);
    vi.advanceTimersByTime(400);
    const settled = state().header;
    windowManager.moveHeaderToDisplay(1);
    vi.advanceTimersByTime(80);
    windowManager.moveHeaderToDisplay(2);
    vi.advanceTimersByTime(80);
    windowManager.resizeHeader({ width: 500, height: 60 });
    vi.advanceTimersByTime(400);
    expect({ settled, resized: state().header }).toMatchSnapshot();
  });

  test("Listen grows within its limits and stays above the screen bottom", () => {
    showBoth();
    const heights: Record<string, unknown> = {};
    for (const targetHeight of [100, 450, 900]) {
      windowManager.fitPanelHeight({
        panel: "listen",
        height: targetHeight,
        menuRoom: 0,
      });
      vi.advanceTimersByTime(400);
      heights[targetHeight] = state();
    }
    windowManager.dragHeaderTo({ x: 800, y: 700 });
    win("header").emit("moved");
    vi.advanceTimersByTime(400);
    windowManager.fitPanelHeight({ panel: "listen", height: 480, menuRoom: 0 });
    vi.advanceTimersByTime(400);
    heights.nearBottom = state();
    expect(heights).toMatchSnapshot();
  });

  describe("the height and the position of a panel are decided together", () => {
    const TALLEST = { ask: 650, listen: 500 } as const;
    const PANELS = ["ask", "listen"] as const;
    const EDGE = 10;

    const putHeaderAt = (y: number) => {
      windowManager.dragHeaderTo({ x: 780, y });
      win("header").emit("moved");
      vi.advanceTimersByTime(400);
    };
    const placed = (panel: "ask" | "listen") => {
      const { y, height } = win(panel).getBounds();
      return { top: y, bottom: y + height };
    };
    const spotsWhere = (
      wrong: (spot: {
        top: number;
        bottom: number;
        header: { top: number; bottom: number };
      }) => boolean,
      panel: "ask" | "listen",
    ) => {
      const { workArea } = PRIMARY;
      const found: unknown[] = [];
      const lowest = workArea.y + workArea.height - 47;
      for (let y = workArea.y; y <= lowest; y += 8) {
        putHeaderAt(y);
        windowManager.fitPanelHeight({
          panel,
          height: TALLEST[panel],
          menuRoom: 0,
        });
        vi.advanceTimersByTime(400);
        const spot = { ...placed(panel), header: { top: y, bottom: y + 47 } };
        if (wrong(spot)) found.push(spot);
      }
      return found;
    };

    test.each(PANELS)(
      "a full %s is never past the edge of the screen",
      (panel) => {
        windowManager.windows.setVisibility({ window: panel, visible: true });
        const { workArea } = PRIMARY;
        expect(
          spotsWhere(
            ({ top, bottom }) =>
              top < workArea.y + EDGE ||
              bottom > workArea.y + workArea.height - EDGE,
            panel,
          ),
        ).toEqual([]);
      },
    );

    test.each(PANELS)("a full %s never covers the header", (panel) => {
      windowManager.windows.setVisibility({ window: panel, visible: true });
      expect(
        spotsWhere(
          ({ top, bottom, header }) =>
            top < header.bottom && bottom > header.top,
          panel,
        ),
      ).toEqual([]);
    });

    test("a panel that was cut short gets its height back when the header makes room", () => {
      windowManager.windows.setVisibility({ window: "ask", visible: true });
      putHeaderAt(450);
      windowManager.fitPanelHeight({ panel: "ask", height: 650, menuRoom: 0 });
      vi.advanceTimersByTime(400);
      const cut = placed("ask");
      putHeaderAt(100);
      expect({ cut, whole: placed("ask") }).toEqual({
        cut: { top: 505, bottom: 1070 },
        whole: { top: 155, bottom: 805 },
      });
    });

    describe("macOS carries Ask and Listen along with the header", () => {
      const carryPanels = ({ lateBy }: { lateBy: number | null }) => {
        const header = win("header");
        const setPosition = header.setPosition;
        const carry = (by: number) => {
          for (const panel of PANELS.map(win)) {
            if (by === 0 || !panel.isVisible()) continue;
            const { y } = panel.getBounds();
            panel.setBounds({ y: y + by });
            panel.emit("moved");
          }
        };
        header.setPosition = (x, y) => {
          const by = y - header.getBounds().y;
          setPosition(x, y);
          header.emit("moved");
          if (lateBy === null) carry(by);
          else setTimeout(() => carry(by), lateBy);
        };
      };

      test.each([
        { when: "in the same step", lateBy: null },
        { when: "a moment later", lateBy: 20 },
      ])("$when, and they still end beside it", ({ lateBy }) => {
        showBoth();
        windowManager.fitPanelHeight({
          panel: "ask",
          height: TALLEST.ask,
          menuRoom: 0,
        });
        carryPanels({ lateBy });
        const wrong: unknown[] = [];
        for (const y of [271, 461, 556, 651, 793, 1033, 34]) {
          windowManager.dragHeaderTo({ x: 780, y });
          vi.advanceTimersByTime(400);
          const header = win("header").getBounds();
          for (const panel of PANELS) {
            const { top, bottom } = placed(panel);
            const gap = Math.max(
              top - header.y - header.height,
              header.y - bottom,
            );
            if (gap !== 8) wrong.push({ panel, top, bottom, header: header.y });
          }
        }
        expect(wrong).toEqual([]);
      });
    });

    test.each(PANELS)(
      "%s gets its height back when something else resizes it",
      (panel) => {
        showBoth();
        windowManager.fitPanelHeight({ panel, height: 400, menuRoom: 0 });
        vi.advanceTimersByTime(400);
        const before = win(panel).getBounds();
        win(panel).setBounds({ y: before.y + 95, height: before.height + 51 });
        win(panel).emit("resize");
        vi.advanceTimersByTime(400);
        expect(win(panel).getBounds()).toEqual(before);
      },
    );

    test("a panel opened again after signing out forgets the old height", () => {
      windowManager.fitPanelHeight({
        panel: "listen",
        height: TALLEST.listen,
        menuRoom: 0,
      });
      windowManager.setHeaderKind("auth");
      const before = created.length;
      windowManager.setHeaderKind("main");
      const listen = created.slice(before).find((w) => nameOf(w) === "listen");
      windowManager.windows.setVisibility({ window: "listen", visible: true });
      vi.advanceTimersByTime(400);
      expect(listen?.getBounds().height).toBe(250);
    });

    test("a panel measured while hidden opens on the screen", () => {
      putHeaderAt(450);
      windowManager.fitPanelHeight({ panel: "ask", height: 650, menuRoom: 0 });
      windowManager.windows.setVisibility({ window: "ask", visible: true });
      vi.advanceTimersByTime(400);
      expect(placed("ask")).toEqual({ top: 505, bottom: 1070 });
    });
  });

  test("dragging the header is clamped to the screen", () => {
    windowManager.dragHeaderTo({ x: -50, y: 5000 });
    const clamped = windowManager.headerBounds();
    windowManager.dragHeaderTo({ x: 100, y: 200 });
    expect({ clamped, moved: windowManager.headerBounds() }).toEqual({
      clamped: { x: 0, y: 1033, width: 353, height: 47 },
      moved: { x: 100, y: 200, width: 353, height: 47 },
    });
  });

  test("moving to another display keeps the header's relative place", () => {
    useDisplays([PRIMARY, SHORT_RIGHT]);
    showBoth();
    const listed = windowManager.displayList();
    takeTimeline();
    windowManager.moveHeaderToDisplay(2);
    vi.advanceTimersByTime(400);
    const onSecond = state();
    const listedAfter = windowManager.displayList();
    expect({ listed, listedAfter, onSecond }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("moving to a display stacked above keeps the header's relative place", () => {
    useDisplays([PRIMARY, STACKED_ABOVE]);
    showBoth();
    takeTimeline();
    windowManager.moveHeaderToDisplay(STACKED_ABOVE.id);
    vi.advanceTimersByTime(1000);
    expect({
      listed: windowManager.displayList(),
      onAbove: state(),
    }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("removing the header's display puts it back on the primary display", () => {
    useDisplays([PRIMARY, SHORT_RIGHT]);
    showBoth();
    windowManager.moveHeaderToDisplay(2);
    vi.advanceTimersByTime(400);
    takeTimeline();
    emitDisplayEvent("display-removed", PRIMARY);
    const otherDisplayRemoved = takeTimeline();
    emitDisplayEvent("display-removed", SHORT_RIGHT);
    expect(otherDisplayRemoved).toEqual([]);
    expect(takeTimeline()).toMatchSnapshot();
    expect(state()).toMatchSnapshot();
    useDisplays([PRIMARY]);
    windowManager.moveHeaderToDisplay(1);
    vi.advanceTimersByTime(400);
    emitDisplayEvent("display-removed", SHORT_RIGHT);
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("a display metrics change moves the windows at once", () => {
    showBoth();
    useDisplays([
      { ...PRIMARY, workArea: { x: 0, y: 0, width: 1280, height: 800 } },
    ]);
    takeTimeline();
    emitDisplayEvent("display-metrics-changed");
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("the recovery toast opens centered under the header", () => {
    windowManager.showRecoveryToast({
      session: {
        id: StrandedSessionId,
        title: "Standup",
        started_at: null,
      },
    });
    const underHeader = state()["recovery-toast"];
    windowManager.showRecoveryToast({
      session: {
        id: StrandedSessionId,
        title: "Standup",
        started_at: null,
      },
      headerBounds: { x: 100, y: 100, width: 400, height: 40 },
    });
    expect({
      underHeader,
      givenBounds: state()["recovery-toast"],
    }).toMatchSnapshot();
  });

  test("Show / Hide hides every open window and brings the same ones back", () => {
    showBoth();
    windowManager.showSettings();
    takeTimeline();
    windowManager.windows.toggleAllVisibility({ visible: false });
    const hidden = state();
    windowManager.windows.toggleAllVisibility({ visible: false });
    windowManager.windows.toggleAllVisibility({ visible: true });
    expect({ hidden, shown: state() }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
    expect(headerEvents()).toMatchSnapshot();
  });

  test("Listen slides aside for Ask when the system reports Ask as shown at once", () => {
    windowManager.windows.setVisibility({ window: "listen", visible: true });
    vi.advanceTimersByTime(400);
    const ask = win("ask");
    const show = ask.show;
    ask.show = () => {
      show();
      ask.emit("show");
    };
    const leftEdge = () => win("listen").getBounds().x;
    const start = leftEdge();
    windowManager.windows.setVisibility({ window: "ask", visible: true });
    const atOnce = leftEdge();
    vi.advanceTimersByTime(100);
    const halfway = leftEdge();
    vi.advanceTimersByTime(300);
    const end = leftEdge();

    expect(atOnce).toBe(start);
    expect(halfway).toBeLessThan(start);
    expect(halfway).toBeGreaterThan(end);
    expect(end + win("listen").getBounds().width).toBeLessThanOrEqual(
      ask.getBounds().x,
    );
  });

  test("Ask and Listen stay side by side when macOS hides and shows the app and Listen grew meanwhile", () => {
    showBoth();
    const panels = [win("listen"), win("ask")];
    for (const panel of panels) panel.hide();
    windowManager.fitPanelHeight({ panel: "listen", height: 420, menuRoom: 0 });
    for (const panel of panels) {
      panel.showInactive();
      panel.emit("show");
    }

    const listen = win("listen").getBounds();
    expect(listen.height).toBe(420);
    expect(listen.x + listen.width).toBeLessThanOrEqual(
      win("ask").getBounds().x,
    );
  });

  test("Show brings Ask and Listen back side by side, whatever changed while they were hidden", () => {
    showBoth();
    windowManager.windows.toggleAllVisibility({ visible: false });
    windowManager.fitPanelHeight({ panel: "listen", height: 420, menuRoom: 0 });
    useDisplays([SHORT_LAPTOP]);
    emitDisplayEvent("display-metrics-changed");
    windowManager.windows.toggleAllVisibility({ visible: true });

    const listen = win("listen").getBounds();
    const ask = win("ask").getBounds();
    const { workArea } = SHORT_LAPTOP;
    expect(listen.x + listen.width).toBeLessThanOrEqual(ask.x);
    for (const { y, height } of [listen, ask]) {
      expect(y).toBeGreaterThanOrEqual(workArea.y);
      expect(y + height).toBeLessThanOrEqual(workArea.y + workArea.height);
    }
  });
});
