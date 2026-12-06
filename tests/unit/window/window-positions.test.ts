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
    windowManager.watchDisplays();
    windowManager.createWindows({
      shortcuts: { registerShortcuts: () => undefined },
      ask: { closeIfEmpty: () => undefined },
    });
    windowManager.handleHeaderStateChanged("main");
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
    windowManager.showScreenshotWindow({
      base64Data: "IMAGE",
      position: { x: 30, y: 40 },
    });
    windowManager.showRecoveryToast({
      sessionInfo: {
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
    windowManager.moveHeaderTo({ newX: 200, newY: 900 });
    showBoth();
    expect(state()).toMatchSnapshot();
  });

  test("on a short screen Listen and Ask go where there is more room", () => {
    useDisplays([SHORT_RIGHT]);
    windowManager.moveHeaderTo({ newX: 1950, newY: 100 });
    showBoth();
    const nearTop = state();
    windowManager.moveHeaderTo({ newX: 3000, newY: 600 });
    vi.advanceTimersByTime(400);
    windowManager.windows.setVisibility({ window: "ask", visible: false });
    vi.advanceTimersByTime(400);
    windowManager.windows.setVisibility({ window: "ask", visible: true });
    vi.advanceTimersByTime(400);
    expect({ nearTop, nearBottomRight: state() }).toMatchSnapshot();
  });

  test("with too little room above and below, Listen opens on the roomier side, above on a tie", () => {
    const listenTopFor = (header: { x: number; y: number }) => {
      windowManager.moveHeaderTo({ newX: header.x, newY: header.y });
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
    const besideRoom = {
      nearLeftEdge: listenTopFor({ x: 10, y: 380 }),
      roomRight800: listenTopFor({ x: 213, y: 380 }),
      roomRight793: listenTopFor({ x: 220, y: 380 }),
      nearRightEdge: listenTopFor({ x: 1003, y: 380 }),
    };
    useDisplays([EVEN_ROOM]);
    const tie = listenTopFor({ x: 506, y: 340 });
    expect({ centered, besideRoom, tie }).toEqual({
      centered: {
        281: 336,
        282: 337,
        345: 87,
        380: 122,
        399: 141,
        400: 142,
        401: 143,
      },
      besideRoom: {
        nearLeftEdge: 435,
        roomRight800: 435,
        roomRight793: 122,
        nearRightEdge: 435,
      },
      tie: 82,
    });
  });

  test("Settings shows at once under the header and hides 200 ms later", () => {
    windowManager.showSettingsWindow();
    windowManager.hideSettingsWindow();
    vi.advanceTimersByTime(199);
    const beforeHide = state().settings;
    vi.advanceTimersByTime(1);
    windowManager.showSettingsWindow();
    windowManager.hideSettingsWindow();
    windowManager.showSettingsWindow();
    vi.advanceTimersByTime(400);
    expect({ beforeHide, end: state().settings }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("Plan shows under the header and hides 200 ms later unless cancelled", () => {
    windowManager.moveHeaderTo({ newX: 1800, newY: 1040 });
    windowManager.showPlanWindow(true);
    windowManager.hidePlanWindow();
    windowManager.cancelHidePlanWindow();
    vi.advanceTimersByTime(400);
    const kept = state().plan;
    windowManager.showPlanWindow(false);
    vi.advanceTimersByTime(400);
    expect({ kept, end: state().plan }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("Screenshot opens where asked and hides 200 ms later unless cancelled", () => {
    windowManager.showScreenshotWindow({
      base64Data: "IMAGE",
      position: { x: 30, y: 40 },
    });
    vi.advanceTimersByTime(100);
    windowManager.hideScreenshotWindow();
    windowManager.cancelHideScreenshotWindow();
    vi.advanceTimersByTime(400);
    windowManager.showScreenshotWindow({
      base64Data: "IMAGE2",
      position: { x: 60, y: 70 },
    });
    windowManager.hideScreenshotWindow();
    vi.advanceTimersByTime(400);
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("arrow keys move the header a step and the open windows follow", () => {
    showBoth();
    takeTimeline();
    for (const direction of ["left", "down", "right", "up"] as const) {
      windowManager.moveWindowStep(direction);
      vi.advanceTimersByTime(400);
    }
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("a step never leaves the screen", () => {
    for (let i = 0; i < 15; i++) {
      windowManager.moveWindowStep("left");
      vi.advanceTimersByTime(400);
      windowManager.moveWindowStep("up");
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
    windowManager.resizeHeaderWindow({ width: 500, height: 60 });
    vi.advanceTimersByTime(400);
    windowManager.moveHeaderTo({ newX: 1700, newY: 30 });
    windowManager.resizeHeaderWindow({ width: 700, height: 47 });
    vi.advanceTimersByTime(400);
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("a resize while another window animates is skipped", () => {
    windowManager.windows.setVisibility({ window: "listen", visible: true });
    vi.advanceTimersByTime(100);
    windowManager.resizeHeaderWindow({ width: 500, height: 60 });
    vi.advanceTimersByTime(400);
    expect(state().header).toMatchSnapshot();
  });

  test("Listen grows within its limits and stays above the screen bottom", () => {
    showBoth();
    const heights: Record<string, unknown> = {};
    for (const targetHeight of [100, 450, 900]) {
      windowManager.adjustWindowHeight({ winName: "listen", targetHeight });
      vi.advanceTimersByTime(400);
      heights[targetHeight] = state();
    }
    windowManager.moveHeaderTo({ newX: 800, newY: 700 });
    vi.advanceTimersByTime(400);
    windowManager.adjustWindowHeight({ winName: "listen", targetHeight: 480 });
    vi.advanceTimersByTime(400);
    heights.nearBottom = state();
    expect(heights).toMatchSnapshot();
  });

  test("dragging the header is clamped to the screen", () => {
    windowManager.moveHeaderTo({ newX: -50, newY: 5000 });
    const clamped = windowManager.getHeaderPosition();
    windowManager.moveHeaderTo({ newX: 100, newY: 200 });
    expect({ clamped, moved: windowManager.getHeaderPosition() }).toEqual({
      clamped: { x: 0, y: 1033, width: 353, height: 47 },
      moved: { x: 100, y: 200, width: 353, height: 47 },
    });
  });

  test("moving to another display keeps the header's relative place", () => {
    useDisplays([PRIMARY, SHORT_RIGHT]);
    showBoth();
    const listed = windowManager.listDisplays();
    takeTimeline();
    windowManager.moveToDisplay(2);
    vi.advanceTimersByTime(400);
    const onSecond = state();
    const listedAfter = windowManager.listDisplays();
    expect({ listed, listedAfter, onSecond }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("moving to a display stacked above keeps the header's relative place", () => {
    useDisplays([PRIMARY, STACKED_ABOVE]);
    showBoth();
    takeTimeline();
    windowManager.moveToDisplay(STACKED_ABOVE.id);
    vi.advanceTimersByTime(1000);
    expect({
      listed: windowManager.listDisplays(),
      onAbove: state(),
    }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
  });

  test("removing the header's display puts it back on the primary display", () => {
    useDisplays([PRIMARY, SHORT_RIGHT]);
    showBoth();
    windowManager.moveToDisplay(2);
    vi.advanceTimersByTime(400);
    takeTimeline();
    emitDisplayEvent("display-removed", PRIMARY);
    const otherDisplayRemoved = takeTimeline();
    emitDisplayEvent("display-removed", SHORT_RIGHT);
    expect(otherDisplayRemoved).toEqual([]);
    expect(takeTimeline()).toMatchSnapshot();
    expect(state()).toMatchSnapshot();
    useDisplays([PRIMARY]);
    windowManager.moveToDisplay(1);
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
      sessionInfo: {
        id: StrandedSessionId,
        title: "Standup",
        started_at: null,
      },
    });
    const underHeader = state()["recovery-toast"];
    windowManager.showRecoveryToast({
      sessionInfo: {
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
    windowManager.showSettingsWindow();
    takeTimeline();
    windowManager.windows.toggleAllVisibility({ visible: false });
    const hidden = state();
    windowManager.windows.toggleAllVisibility({ visible: false });
    windowManager.windows.toggleAllVisibility({ visible: true });
    expect({ hidden, shown: state() }).toMatchSnapshot();
    expect(takeTimeline()).toMatchSnapshot();
    expect(headerEvents()).toMatchSnapshot();
  });
});
