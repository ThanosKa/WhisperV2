import { BrowserWindow, screen, app, shell } from "electron";
import type {
  BrowserWindowConstructorOptions,
  Display,
  Rectangle,
} from "electron";
import path from "node:path";
import { env } from "@/main/config/env";
import { logger } from "@/main/logger/logger";
import { sendEvent } from "@/main/ipc/send-event";
import type { EventArgs, EventChannel } from "@/shared/ipc";
import { apiBaseUrlArgument } from "@/shared/preload-arguments";
import type { DisplayList, Outcome } from "@/shared/ipc-types";
import { WindowAnimator } from "./window-animator";
import {
  FEATURE_WINDOW_NAMES,
  WINDOW_CATALOG,
  isWindowName,
  type FeatureWindowName,
  type WindowName,
} from "./window-catalog";
import * as layout from "./window-layout";
import type { Direction, Position, WindowLayout } from "./window-layout";
import { loadPage, pageLocation } from "./window-pages";
import { createWindowRegistry } from "./window-registry";

const log = logger.child({ module: "WindowManager" });

const PRELOAD_PATH = path.join(__dirname, "../preload/preload.js");
const HIDE_DELAY_MS = 200;
const SCREENSHOT_SIZE = { width: 400, height: 300 };

type Visibility = { listen?: boolean; ask?: boolean };
type Timer = ReturnType<typeof setTimeout>;

let isContentProtectionOn = true;
const lastVisibleWindows = new Set<WindowName>(["header"]);
let currentHeaderState = "apikey";

const registry = createWindowRegistry();
const animator = new WindowAnimator((name) => registry.get(name));
const hideTimers = new Map<FeatureWindowName, Timer>();

const failureReason = (e: unknown): string =>
  (e instanceof Error && e.message) || "unknown";

const displayNearest = (bounds: Rectangle): Display =>
  screen.getDisplayNearestPoint({
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  });

const displayOf = (win: BrowserWindow | null): Display =>
  win ? displayNearest(win.getBounds()) : screen.getPrimaryDisplay();

function notifyWindowVisibility({
  name,
  visible,
}: {
  name: WindowName;
  visible: boolean;
}) {
  if (name !== "listen") return;
  const header = registry.get("header");
  if (!header) return;
  try {
    sendEvent({
      webContents: header.webContents,
      channel: "listen-window-visibility",
      args: [visible],
    });
  } catch (e) {
    log.warn({ err: e, name }, "Failed to notify window visibility");
  }
}

function cancelHide(name: FeatureWindowName) {
  const timer = hideTimers.get(name);
  if (timer) clearTimeout(timer);
  hideTimers.delete(name);
}

function scheduleHide({
  name,
  win,
}: {
  name: FeatureWindowName;
  win: BrowserWindow;
}) {
  cancelHide(name);
  hideTimers.set(
    name,
    setTimeout(() => {
      hideTimers.delete(name);
      if (win.isDestroyed()) return;
      win.setAlwaysOnTop(false);
      win.hide();
    }, HIDE_DELAY_MS),
  );
}

function bringToFront(win: BrowserWindow) {
  win.show();
  win.setAlwaysOnTop(true);
  win.moveTop();
}

function visibleFeatureWindows(): Visibility {
  const visible: Visibility = {};
  if (registry.get("listen")?.isVisible()) visible.listen = true;
  if (registry.get("ask")?.isVisible()) visible.ask = true;
  return visible;
}

function featureLayout({
  visibility,
  header,
}: {
  visibility: Visibility;
  header?: Rectangle;
}): WindowLayout {
  const headerBounds = header ?? registry.get("header")?.getBounds();
  if (!headerBounds) return {};
  const sizeIf = (name: "ask" | "listen") =>
    (visibility[name] && registry.get(name)?.getBounds()) || null;
  return layout.featureWindowLayout({
    header: headerBounds,
    workArea: displayNearest(headerBounds).workArea,
    ask: sizeIf("ask"),
    listen: sizeIf("listen"),
  });
}

function updateChildWindowLayouts(animated = true) {
  const visibility = visibleFeatureWindows();
  if (Object.keys(visibility).length === 0) return;
  animator.animateLayout({ layout: featureLayout({ visibility }), animated });
}

function positionOnDisplay({
  win,
  displayId,
}: {
  win: BrowserWindow;
  displayId: number;
}): Position | null {
  const target = screen.getAllDisplays().find((d) => d.id === displayId);
  if (!target) return null;
  const bounds = win.getBounds();
  const current = displayNearest(bounds);
  if (current.id === target.id) return { x: bounds.x, y: bounds.y };
  return layout.positionOnDisplay({
    bounds,
    from: current.workArea,
    to: target.workArea,
  });
}

const showSettingsWindow = () => {
  handleWindowVisibilityRequest({ name: "settings", shouldBeVisible: true });
};

const hideSettingsWindow = () => {
  handleWindowVisibilityRequest({ name: "settings", shouldBeVisible: false });
};

const showScreenshot = ({
  win,
  position,
}: {
  win: BrowserWindow;
  position: Position | undefined;
}) => {
  if (position) {
    win.setBounds({ x: position.x, y: position.y, ...SCREENSHOT_SIZE });
  }
  bringToFront(win);
};

const showScreenshotWindow = ({
  base64Data,
  position,
}: {
  base64Data: string;
  position?: Position | undefined;
}) => {
  const screenshotWin = registry.get("screenshot");
  if (!screenshotWin) {
    const header = registry.get("header");
    if (!header) return;
    const created = createFeatureWindow({ header, name: "screenshot" });
    created.webContents.once("did-finish-load", () => {
      if (!created.isDestroyed())
        sendEvent({
          webContents: created.webContents,
          channel: "screenshot:data",
          args: [base64Data],
        });
    });
    setTimeout(() => {
      const win = registry.get("screenshot");
      if (win) showScreenshot({ win, position });
    }, 100);
    return;
  }

  cancelHide("screenshot");
  sendEvent({
    webContents: screenshotWin.webContents,
    channel: "screenshot:data",
    args: [base64Data],
  });
  showScreenshot({ win: screenshotWin, position });
};

const hideScreenshotWindow = () => {
  const win = registry.get("screenshot");
  if (win) scheduleHide({ name: "screenshot", win });
};

const cancelHideScreenshotWindow = () => cancelHide("screenshot");

const hidePlanWindow = () => {
  const win = registry.get("plan");
  if (win) scheduleHide({ name: "plan", win });
};

const cancelHidePlanWindow = () => cancelHide("plan");

const showPlanWindow = (visible: boolean) => {
  const plan = registry.get("plan");
  if (!plan) {
    log.warn("Plan window not found or destroyed");
    return;
  }
  if (!visible) {
    hidePlanWindow();
    return;
  }

  cancelHide("plan");
  const header = registry.get("header");
  if (!header) {
    log.warn("Could not calculate plan window position");
    return;
  }
  const pos = layout.planPosition({
    header: header.getBounds(),
    plan: plan.getBounds(),
    workArea: displayOf(header).workArea,
  });
  plan.setPosition(pos.x, pos.y);
  plan.showInactive();
  plan.setAlwaysOnTop(true);
  plan.moveTop();
};

const showRecoveryToastIn = ({
  win,
  sessionInfo,
  headerBounds,
}: {
  win: BrowserWindow;
  sessionInfo: EventArgs["recovery-toast:show"][0];
  headerBounds: Rectangle | undefined;
}) => {
  const header = headerBounds ?? registry.get("header")?.getBounds();
  if (header) win.setBounds(layout.recoveryToastBounds({ header }));
  sendEvent({
    webContents: win.webContents,
    channel: "recovery-toast:show",
    args: [sessionInfo],
  });
  bringToFront(win);
};

const showRecoveryToast = ({
  sessionInfo,
  headerBounds,
}: {
  sessionInfo: EventArgs["recovery-toast:show"][0];
  headerBounds?: Rectangle | undefined;
}) => {
  const toastWin = registry.get("recoveryToast");
  if (toastWin) {
    showRecoveryToastIn({ win: toastWin, sessionInfo, headerBounds });
    return;
  }
  const header = registry.get("header");
  if (!header) return;
  const created = createFeatureWindow({ header, name: "recoveryToast" });
  created.webContents.once("did-finish-load", () => {
    if (created.isDestroyed()) return;
    showRecoveryToastIn({ win: created, sessionInfo, headerBounds });
  });
};

const moveWindowStep = (direction: Direction) => {
  const header = registry.get("header");
  if (!header) return;
  const bounds = header.getBounds();
  const targetPosition = layout.stepPosition({
    header: bounds,
    direction,
    workArea: displayOf(header).workArea,
  });
  const childLayout = featureLayout({
    visibility: visibleFeatureWindows(),
    header: { ...bounds, ...targetPosition },
  });

  animator.animateWindowPosition({ win: header, targetPosition });
  animator.animateLayout({ layout: childLayout });
};

const moveToEdge = ({ direction }: { direction: Direction }) => {
  const header = registry.get("header");
  if (!header) return;
  animator.animateWindowPosition({
    win: header,
    targetPosition: layout.edgePosition({
      header: header.getBounds(),
      direction,
      workArea: displayOf(header).workArea,
    }),
    onComplete: () => updateChildWindowLayouts(true),
  });
};

const moveHeaderToDisplay = ({ displayId }: { displayId: number }) => {
  const header = registry.get("header");
  if (!header) return;
  const targetPosition = positionOnDisplay({ win: header, displayId });
  if (!targetPosition) return;
  animator.animateWindowPosition({
    win: header,
    targetPosition,
    onComplete: () => updateChildWindowLayouts(true),
  });
};

function animateResize({
  win,
  targetBounds,
}: {
  win: BrowserWindow;
  targetBounds: Rectangle;
}) {
  const wasResizable = win.isResizable();
  if (!wasResizable) win.setResizable(true);

  animator.animateWindowBounds({
    win,
    targetBounds,
    onComplete: () => {
      if (!wasResizable) win.setResizable(false);
      updateChildWindowLayouts(true);
    },
  });
}

const resizeHeaderWindow = ({
  width,
  height,
}: {
  width: number;
  height: number;
}) => {
  const header = registry.get("header");
  if (!header || animator.isAnimating) return;
  animateResize({
    win: header,
    targetBounds: layout.headerResize({
      header: header.getBounds(),
      workArea: displayOf(header).workArea,
      width,
      height,
    }),
  });
};

const getHeaderPosition = (): Rectangle =>
  registry.get("header")?.getBounds() ?? { x: 0, y: 0, width: 0, height: 0 };

const moveHeaderTo = ({ newX, newY }: { newX: number; newY: number }) => {
  const header = registry.get("header");
  if (!header) return;
  const position = layout.clampToWorkArea({
    position: { x: newX, y: newY },
    size: header.getBounds(),
    workArea: displayOf(header).workArea,
  });
  header.setPosition(position.x, position.y);
};

const adjustWindowHeight = ({
  winName,
  targetHeight,
}: {
  winName: string;
  targetHeight: number;
}) => {
  const win = isWindowName(winName) ? registry.get(winName) : null;
  if (!win) return;
  animateResize({
    win,
    targetBounds: layout.heightAdjustment({
      bounds: win.getBounds(),
      targetHeight,
      minHeight: win.getMinimumSize()[1] ?? 0,
      maxHeight: win.getMaximumSize()[1] ?? 0,
      workArea: displayOf(win).workArea,
      header: registry.get("header")?.getBounds() ?? null,
    }),
  });
};

function setWindowVisibility({
  name,
  visible,
}: {
  name: string;
  visible: boolean;
}): Outcome {
  try {
    if (!isWindowName(name)) {
      log.warn({ name }, "Window not found or destroyed");
      return { success: true };
    }
    handleWindowVisibilityRequest({ name, shouldBeVisible: visible });
    return { success: true };
  } catch (e) {
    log.error({ err: e, name }, "Failed to set window visibility");
    return { success: false, error: failureReason(e) };
  }
}

function isWindowVisible(name: string): boolean {
  return isWindowName(name) && (registry.get(name)?.isVisible() ?? false);
}

function changeAllWindowsVisibility({
  targetVisibility,
}: {
  targetVisibility: boolean;
}) {
  const header = registry.get("header");
  if (!header || header.isVisible() === targetVisibility) return;

  if (targetVisibility) {
    for (const name of lastVisibleWindows) {
      const win = registry.get(name);
      if (!win) continue;
      win.show();
      notifyWindowVisibility({ name, visible: true });
    }
    return;
  }

  lastVisibleWindows.clear();
  for (const name of registry.names()) {
    if (registry.get(name)?.isVisible()) lastVisibleWindows.add(name);
  }
  for (const name of lastVisibleWindows) {
    if (name === "header") continue;
    const win = registry.get(name);
    if (!win) continue;
    win.hide();
    notifyWindowVisibility({ name, visible: false });
  }
  header.hide();
}

const slideOffset = ({
  name,
  bounds,
}: {
  name: "listen" | "ask";
  bounds: Rectangle;
}): Rectangle =>
  name === "listen"
    ? { ...bounds, x: bounds.x - 50 }
    : { ...bounds, y: bounds.y - 20 };

function showFeatureWindow({
  name,
  win,
}: {
  name: "listen" | "ask";
  win: BrowserWindow;
}) {
  const other = name === "listen" ? "ask" : "listen";
  const targetLayout = featureLayout({
    visibility: {
      [name]: true,
      [other]: registry.get(other)?.isVisible() ?? false,
    },
  });
  const targetBounds = targetLayout[name];
  if (!targetBounds) return;

  win.setOpacity(0);
  win.setBounds(slideOffset({ name, bounds: targetBounds }));
  win.show();

  animator.fade({ win, to: 1 });
  animator.animateLayout({ layout: targetLayout });
  notifyWindowVisibility({ name, visible: true });
}

function hideFeatureWindow({
  name,
  win,
}: {
  name: "listen" | "ask";
  win: BrowserWindow;
}) {
  const other = name === "listen" ? "ask" : "listen";
  const otherLayout = featureLayout({
    visibility: { [other]: registry.get(other)?.isVisible() ?? false },
  });

  animator.fade({
    win,
    to: 0,
    onComplete: () => {
      win.hide();
      notifyWindowVisibility({ name, visible: false });
    },
  });
  animator.animateWindowPosition({
    win,
    targetPosition: slideOffset({ name, bounds: win.getBounds() }),
  });
  animator.animateLayout({ layout: otherLayout });
}

function handleWindowVisibilityRequest({
  name,
  shouldBeVisible,
}: {
  name: WindowName;
  shouldBeVisible: boolean;
}) {
  log.info({ name, shouldBeVisible }, "Request: set window visibility");
  const win = registry.get(name);
  if (!win) {
    log.warn({ name }, "Window not found or destroyed");
    return;
  }

  if (name === "settings") {
    if (!shouldBeVisible) {
      scheduleHide({ name, win });
      return;
    }
    cancelHide(name);
    const header = registry.get("header");
    if (!header) {
      log.warn("Could not calculate settings window position");
      return;
    }
    win.setBounds(
      layout.settingsPosition({
        header: header.getBounds(),
        settings: win.getBounds(),
        workArea: displayOf(header).workArea,
      }),
    );
    bringToFront(win);
    return;
  }

  if (win.isVisible() === shouldBeVisible) {
    notifyWindowVisibility({ name, visible: shouldBeVisible });
    return;
  }

  if (name === "listen" || name === "ask") {
    if (shouldBeVisible) showFeatureWindow({ name, win });
    else hideFeatureWindow({ name, win });
  }
}

const setContentProtection = (status: boolean) => {
  isContentProtectionOn = status;
  log.info({ enabled: isContentProtectionOn }, "Content protection toggled");
  for (const name of registry.names()) {
    registry.get(name)?.setContentProtection(isContentProtectionOn);
  }
};

const getContentProtectionStatus = () => isContentProtectionOn;

const toggleContentProtection = () => {
  const newStatus = !getContentProtectionStatus();
  setContentProtection(newStatus);
  return newStatus;
};

const openPersonalizePage = ({
  dashboardUrl,
}: {
  dashboardUrl: string | null;
}) => {
  if (!dashboardUrl) {
    log.warn("Dashboard not started, not opening the personalization page");
    return;
  }
  const personalizeUrl = `${dashboardUrl}/personalize`;
  void shell.openExternal(personalizeUrl);
  log.info({ personalizeUrl }, "Opening personalization page");
};

function listDisplays(): DisplayList {
  try {
    const primaryId = screen.getPrimaryDisplay().id;
    const displays = screen.getAllDisplays().map((d, index) => ({
      id: d.id,
      name: `Monitor ${index + 1}${d.id === primaryId ? " (Primary)" : ""}`,
      isPrimary: d.id === primaryId,
      bounds: d.bounds,
      workArea: d.workArea,
      scaleFactor: d.scaleFactor,
    }));
    return { currentDisplayId: displayOf(registry.get("header")).id, displays };
  } catch (e) {
    log.error({ err: e }, "Failed to list displays");
    return { currentDisplayId: null, displays: [] };
  }
}

function moveToDisplay(displayId: number): Outcome {
  try {
    moveHeaderToDisplay({ displayId });
    return { success: true };
  } catch (e) {
    log.error({ err: e, displayId }, "Failed to move to display");
    return { success: false, error: failureReason(e) };
  }
}

function createWindow({
  name,
  options,
}: {
  name: WindowName;
  options: BrowserWindowConstructorOptions;
}): BrowserWindow {
  const spec = WINDOW_CATALOG[name];
  const win = new BrowserWindow({
    ...spec.options,
    ...options,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: PRELOAD_PATH,
      additionalArguments: [apiBaseUrlArgument(env.API_BASE_URL)],
      ...spec.webPreferences,
    },
  });
  win.setContentProtection(isContentProtectionOn);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  if (process.platform === "darwin") win.setWindowButtonVisibility(false);

  const location = pageLocation({
    page: spec,
    rendererUrl: env.ELECTRON_RENDERER_URL,
  });
  loadPage({ win, location }).catch((err: unknown) =>
    log.error(
      { err, window: name, location },
      "Failed to load the window page",
    ),
  );
  if (spec.devTools && !app.isPackaged) {
    win.webContents.openDevTools({ mode: "detach" });
  }
  registry.add({ name, win });
  return win;
}

function createFeatureWindow({
  header,
  name,
}: {
  header: BrowserWindow;
  name: FeatureWindowName;
}): BrowserWindow {
  const open = registry.get(name);
  if (open) return open;

  const win = createWindow({
    name,
    options: WINDOW_CATALOG[name].parent === "header" ? { parent: header } : {},
  });
  if (name === "ask") {
    win.on("blur", () => {
      const focused = BrowserWindow.getFocusedWindow();
      if (!focused || !registry.includes(focused)) askService?.closeIfEmpty();
    });
  }
  return win;
}

const DEFAULT_FEATURE_WINDOWS: FeatureWindowName[] = [
  "listen",
  "ask",
  "settings",
  "plan",
];

function createFeatureWindows({
  header,
  names = DEFAULT_FEATURE_WINDOWS,
}: {
  header: BrowserWindow;
  names?: FeatureWindowName[];
}) {
  for (const name of names) createFeatureWindow({ header, name });
}

function destroyFeatureWindows() {
  for (const name of FEATURE_WINDOW_NAMES) {
    cancelHide(name);
    registry.get(name)?.destroy();
    registry.remove(name);
  }
}

type WindowsDependencies = {
  shortcuts: { registerShortcuts: () => void };
  ask: { closeIfEmpty: () => void };
};
let shortcuts: WindowsDependencies["shortcuts"] | null = null;
let askService: WindowsDependencies["ask"] | null = null;

function createWindows(dependencies: WindowsDependencies) {
  shortcuts = dependencies.shortcuts;
  askService = dependencies.ask;

  const header = createWindow({
    name: "header",
    options: layout.initialHeaderBounds({
      workArea: screen.getPrimaryDisplay().workArea,
    }),
  });

  header.on("moved", () => {
    if (animator.isAnimating) return;
    updateChildWindowLayouts(false);
  });
  header.webContents.once("dom-ready", () => {
    shortcuts?.registerShortcuts();
  });

  if (currentHeaderState === "main") {
    createFeatureWindows({
      header,
      names: ["listen", "ask", "settings", "plan", "recoveryToast"],
    });
  }

  header.on("resize", () => updateChildWindowLayouts(false));
}

function watchDisplays() {
  screen.on("display-removed", (_event, oldDisplay) => {
    log.info({ displayId: oldDisplay.id }, "Display removed");
    const header = registry.get("header");
    if (!header || displayOf(header).id !== oldDisplay.id) return;

    const position = positionOnDisplay({
      win: header,
      displayId: screen.getPrimaryDisplay().id,
    });
    if (!position) return;
    header.setPosition(position.x, position.y, false);
    updateChildWindowLayouts(false);
  });

  screen.on("display-metrics-changed", () => {
    updateChildWindowLayouts(false);
  });
}

const handleHeaderStateChanged = (state: string) => {
  log.info({ state }, "Header state changed");
  currentHeaderState = state;

  if (state === "main") {
    const header = registry.get("header");
    if (header) createFeatureWindows({ header });
  } else {
    destroyFeatureWindows();
  }
  log.info("Reregistering shortcuts due to header state change");
  shortcuts?.registerShortcuts();
};

function forceShowPermissionOnboarding(): Outcome {
  try {
    const header = registry.get("header");
    if (!header) {
      return { success: false, error: "Header window not available" };
    }
    sendEvent({
      webContents: header.webContents,
      channel: "header:force-show-permission",
      args: [],
    });
    return { success: true };
  } catch (e) {
    log.error({ err: e }, "Failed to force show permission onboarding");
    return { success: false, error: failureReason(e) };
  }
}

function send<C extends EventChannel>({
  window,
  channel,
  args,
}: {
  window: WindowName;
  channel: C;
  args: EventArgs[C];
}): void {
  const win = registry.get(window);
  if (!win || win.webContents.isDestroyed()) {
    log.debug({ window, channel }, "Dropped an event for a closed window");
    return;
  }
  sendEvent({ webContents: win.webContents, channel, args });
}

function appDisplayId(): number | null {
  const ask = registry.get("ask");
  const refWin = ask && ask.isVisible() ? ask : registry.get("header");
  return refWin ? displayNearest(refWin.getBounds()).id : null;
}

function focus({ window }: { window: WindowName }): boolean {
  const win = registry.get(window);
  if (!win) return false;
  if (win.isMinimized()) win.restore();
  win.focus();
  return true;
}

const windows = {
  send,
  broadcast<C extends EventChannel>({
    channel,
    args,
  }: {
    channel: C;
    args: EventArgs[C];
  }): void {
    for (const window of registry.names()) send({ window, channel, args });
  },
  openWindowNames: registry.names,
  isOpen: ({ window }: { window: WindowName }): boolean =>
    registry.get(window) !== null,
  isVisible: ({ window }: { window: WindowName }): boolean =>
    registry.get(window)?.isVisible() ?? false,
  setVisibility: ({
    window,
    visible,
  }: {
    window: WindowName;
    visible: boolean;
  }): void =>
    handleWindowVisibilityRequest({ name: window, shouldBeVisible: visible }),
  toggleAllVisibility: ({ visible }: { visible: boolean }): void =>
    changeAllWindowsVisibility({ targetVisibility: visible }),
  moveStep: ({ direction }: { direction: Direction }): void =>
    moveWindowStep(direction),
  moveToEdge,
  appDisplayId,
  focus,
  focusApp: (): boolean =>
    focus({ window: "header" }) ||
    registry.names().some((window) => focus({ window })),
  loadUrl: ({ window, url }: { window: WindowName; url: string }): void => {
    const win = registry.get(window);
    if (win) void win.webContents.loadURL(url);
  },
  executeJavaScript: ({
    window,
    code,
  }: {
    window: WindowName;
    code: string;
  }): Promise<unknown> => {
    const win = registry.get(window);
    if (!win || win.webContents.isDestroyed())
      return Promise.resolve(undefined);
    return win.webContents.executeJavaScript(code);
  },
  reload: ({ window }: { window: WindowName }): void => {
    registry.get(window)?.webContents.reloadIgnoringCache();
  },
  setIgnoreMouseEvents: ({
    window,
    ignore,
  }: {
    window: WindowName;
    ignore: boolean;
  }): void => {
    registry.get(window)?.setIgnoreMouseEvents(ignore, { forward: true });
  },
  destroyAll: (): void => {
    for (const window of registry.names()) {
      log.info({ window }, "Destroying window");
      registry.get(window)?.destroy();
    }
  },
};

export type Windows = typeof windows;
export type { Direction, WindowName };

export {
  createWindows,
  windows,
  toggleContentProtection,
  resizeHeaderWindow,
  watchDisplays,
  getContentProtectionStatus,
  showSettingsWindow,
  hideSettingsWindow,
  showScreenshotWindow,
  hideScreenshotWindow,
  cancelHideScreenshotWindow,
  showPlanWindow,
  hidePlanWindow,
  cancelHidePlanWindow,
  showRecoveryToast,
  openPersonalizePage,
  moveWindowStep,
  handleHeaderStateChanged,
  getHeaderPosition,
  moveHeaderTo,
  adjustWindowHeight,
  listDisplays,
  moveToDisplay,
  forceShowPermissionOnboarding,
  setWindowVisibility,
  isWindowVisible,
};
