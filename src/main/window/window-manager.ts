import { BrowserWindow, app, screen, systemPreferences } from "electron";
import type {
  BrowserWindowConstructorOptions,
  Display,
  Rectangle,
} from "electron";
import path from "node:path";
import { env } from "@/main/config/env";
import { sendEvent } from "@/main/ipc/send-event";
import { logger } from "@/main/logger/logger";
import type {
  EventArgs,
  EventChannel,
  HeaderKind,
  PanelContent,
  PanelFit,
} from "@/shared/ipc-channels";
import type { DisplayList, Outcome } from "@/shared/ipc-types";
import type { Panel } from "@/shared/panel-height";
import { apiBaseUrlArgument } from "@/shared/preload-arguments";
import {
  FEATURE_WINDOW_NAMES,
  type FeatureWindowName,
  type WindowName,
} from "@/shared/window-name";
import { createMotion } from "./motion";
import {
  carriedToScreen,
  keptOnScreen,
  panelFrames,
  panelRoom,
  planSpot,
  resizedHeader,
  settingsFrame,
  settingsSpot,
  snappedHeader,
  startingHeader,
  steppedHeader,
  toastFrame,
  type Direction,
  type PanelFrames,
  type Point,
  type Size,
} from "./placement";
import { WINDOW_CATALOG } from "./window-catalog";
import { loadPage, pageLocation } from "./window-pages";
import { createWindowRegistry } from "./window-registry";

const log = logger.child({ module: "WindowManager" });

const PRELOAD = path.join(__dirname, "../preload/preload.js");
const POPOVER_LINGER_MS = 200;
const SCREENSHOT_PAINT_MS = 100;
const SCREENSHOT_SIZE = { width: 400, height: 300 };

type Popover = "settings" | "plan" | "screenshot";
type StrandedSession = EventArgs["recovery:show-toast"][0];

const PANELS = ["ask", "listen"] as const satisfies readonly Panel[];
const MAIN_WINDOWS: FeatureWindowName[] = ["listen", "ask", "settings", "plan"];

export type OverlayHooks = {
  registerShortcuts: () => void;
  closeAskIfEmpty: () => void;
};

const registry = createWindowRegistry();
const motion = createMotion({
  prefersReducedMotion: () =>
    systemPreferences.getAnimationSettings().prefersReducedMotion,
});
const closing = new Set<BrowserWindow>();
const lingering = new Map<Popover, NodeJS.Timeout>();
const measured = new Map<Panel, PanelContent>();

let hooks: OverlayHooks | null = null;
let headerKind: HeaderKind | null = null;
let contentProtected = true;
let shownBeforeHide: WindowName[] = ["header"];

const failure = (err: unknown): Outcome => ({
  success: false,
  error: (err instanceof Error && err.message) || "unknown",
});

const displayAt = (frame: Rectangle): Display =>
  screen.getDisplayNearestPoint({
    x: frame.x + frame.width / 2,
    y: frame.y + frame.height / 2,
  });

const workAreaOf = (win: BrowserWindow): Rectangle =>
  displayAt(win.getBounds()).workArea;

const isPanel = (name: WindowName): name is Panel =>
  name === "listen" || name === "ask";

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

function tellHeaderShown({
  window,
  shown,
}: {
  window: WindowName;
  shown: boolean;
}) {
  if (window === "listen")
    send({
      window: "header",
      channel: "listen:window-visibility",
      args: [shown],
    });
}

function raise(win: BrowserWindow) {
  win.show();
  win.setAlwaysOnTop(true);
  win.moveTop();
}

const isShown = (win: BrowserWindow | null): boolean =>
  win !== null && win.isVisible() && !closing.has(win);

function fadeIn({ win, present }: { win: BrowserWindow; present: () => void }) {
  const alreadyShown = isShown(win);
  if (!win.isVisible()) win.setOpacity(0);
  if (closing.delete(win)) win.setIgnoreMouseEvents(false);
  present();
  if (!alreadyShown) motion.fade({ win, to: 1 });
}

function fadeOut({
  win,
  onHidden,
}: {
  win: BrowserWindow;
  onHidden: () => void;
}) {
  if (!isShown(win)) return;
  closing.add(win);
  win.setIgnoreMouseEvents(true, { forward: true });
  motion.fade({
    win,
    to: 0,
    onDone: () => {
      closing.delete(win);
      win.hide();
      win.setIgnoreMouseEvents(false);
      onHidden();
    },
  });
}

function buildWindow({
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
      preload: PRELOAD,
      additionalArguments: [apiBaseUrlArgument(env.API_BASE_URL)],
      ...spec.webPreferences,
    },
  });
  win.setContentProtection(contentProtected);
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
  if (spec.devTools && !app.isPackaged)
    win.webContents.openDevTools({ mode: "detach" });
  registry.add({ name, win });
  return win;
}

function featureWindow({
  name,
  header,
}: {
  name: FeatureWindowName;
  header: BrowserWindow;
}): BrowserWindow {
  const open = registry.get(name);
  if (open) return open;
  const win = buildWindow({
    name,
    options: WINDOW_CATALOG[name].parent === "header" ? { parent: header } : {},
  });
  if (isPanel(name)) {
    const putBack = () => followHeader({ animate: false });
    win.on("moved", putBack);
    win.on("resize", putBack);
    win.on("show", putBack);
  }
  if (name === "ask") {
    win.on("blur", () => {
      const focused = BrowserWindow.getFocusedWindow();
      if (!focused || !registry.includes(focused)) hooks?.closeAskIfEmpty();
    });
  }
  return win;
}

function closeFeatureWindows() {
  for (const name of FEATURE_WINDOW_NAMES) {
    if (name === "settings" || name === "plan" || name === "screenshot")
      keepPopover(name);
    registry.get(name)?.destroy();
    registry.remove(name);
  }
  measured.clear();
}

function panelAnchor() {
  const win = registry.get("header");
  if (!win) return null;
  const header = motion.headingTo({ win }) ?? win.getBounds();
  return { header, screen: displayAt(header).workArea };
}

function panelTargets({
  shown,
}: {
  shown: Record<Panel, boolean>;
}): PanelFrames {
  const anchor = panelAnchor();
  if (!anchor) return {};
  const sizeOf = (panel: Panel) => {
    const win = shown[panel] ? registry.get(panel) : null;
    if (!win) return null;
    const { width, height } = win.getBounds();
    return { width, height, menuRoom: 0, ...measured.get(panel) };
  };
  return panelFrames({
    ...anchor,
    listen: sizeOf("listen"),
    ask: sizeOf("ask"),
  });
}

const shownPanels = (): Record<Panel, boolean> => ({
  listen: isShown(registry.get("listen")),
  ask: isShown(registry.get("ask")),
});

function placePanels({
  frames,
  animate,
}: {
  frames: PanelFrames;
  animate: boolean;
}) {
  for (const panel of PANELS) {
    const win = registry.get(panel);
    const to = frames[panel];
    if (!win || !to) continue;
    if (animate) motion.slide({ win, to });
    else if (win.getBounds().height === to.height) motion.place({ win, to });
    else whileResizable({ win, run: () => motion.place({ win, to }) });
  }
}

function followHeader({ animate }: { animate: boolean }) {
  const header = registry.get("header");
  if (header && motion.headingTo({ win: header })) return;
  placePanels({ frames: panelTargets({ shown: shownPanels() }), animate });
}

function showPanel({ panel, win }: { panel: Panel; win: BrowserWindow }) {
  const { [panel]: target, ...others } = panelTargets({
    shown: { ...shownPanels(), [panel]: true },
  });
  if (!target) return;
  placePanels({ frames: { [panel]: target }, animate: false });
  placePanels({ frames: others, animate: true });
  fadeIn({ win, present: () => win.show() });
  tellHeaderShown({ window: panel, shown: true });
}

function hidePanel({ panel, win }: { panel: Panel; win: BrowserWindow }) {
  const others = panelTargets({ shown: { ...shownPanels(), [panel]: false } });
  fadeOut({
    win,
    onHidden: () => tellHeaderShown({ window: panel, shown: false }),
  });
  placePanels({ frames: others, animate: true });
}

function setVisibility({
  window,
  visible,
}: {
  window: WindowName;
  visible: boolean;
}) {
  log.info({ window, visible }, "Window visibility requested");
  if (window === "settings") {
    if (visible) showSettings();
    else hidePopoverSoon("settings");
    return;
  }
  const win = registry.get(window);
  if (!win) {
    log.warn({ window }, "No open window to show or hide");
    return;
  }
  if (!isPanel(window)) return;
  if (isShown(win) === visible) {
    tellHeaderShown({ window, shown: visible });
    return;
  }
  if (visible) showPanel({ panel: window, win });
  else hidePanel({ panel: window, win });
}

function resizeTo({ win, to }: { win: BrowserWindow; to: Rectangle }) {
  whileResizable({ win, run: () => motion.place({ win, to }) });
  followHeader({ animate: false });
}

function whileResizable({ win, run }: { win: BrowserWindow; run: () => void }) {
  const fixedSize = !win.isResizable();
  if (fixedSize) win.setResizable(true);
  run();
  if (fixedSize) win.setResizable(false);
}

export function fitPanelHeight({
  panel,
  ...content
}: { panel: Panel } & PanelContent): PanelFit {
  measured.set(panel, content);
  const { [panel]: to } = panelTargets({
    shown: { ...shownPanels(), [panel]: true },
  });
  placePanels({ frames: { [panel]: to }, animate: false });
  const anchor = panelAnchor();
  return { tallest: anchor ? panelRoom(anchor).height : 0 };
}

function stopLingering(name: Popover) {
  clearTimeout(lingering.get(name));
  lingering.delete(name);
}

export function fitSettingsHeight({ height }: { height: number }) {
  const win = registry.get("settings");
  const header = registry.get("header");
  if (!win || !header) return;
  resizeTo({
    win,
    to: settingsFrame({
      header: header.getBounds(),
      settings: { width: win.getBounds().width, height },
      screen: workAreaOf(header),
    }),
  });
}

export function keepPopover(name: Popover) {
  stopLingering(name);
  const win = registry.get(name);
  if (win && closing.has(win)) fadeIn({ win, present: () => win.moveTop() });
}

export function hidePopoverSoon(name: Popover) {
  const win = registry.get(name);
  if (!win) return;
  stopLingering(name);
  lingering.set(
    name,
    setTimeout(() => {
      lingering.delete(name);
      if (win.isDestroyed()) return;
      fadeOut({ win, onHidden: () => win.setAlwaysOnTop(false) });
    }, POPOVER_LINGER_MS),
  );
}

export function showSettings() {
  const win = registry.get("settings");
  if (!win) {
    log.warn("No settings window to show");
    return;
  }
  keepPopover("settings");
  const header = registry.get("header");
  if (!header) {
    log.warn("No header to place the settings window under");
    return;
  }
  win.setBounds(
    settingsSpot({
      header: header.getBounds(),
      settings: win.getBounds(),
      screen: workAreaOf(header),
    }),
  );
  fadeIn({ win, present: () => raise(win) });
}

export function showPlan() {
  const win = registry.get("plan");
  if (!win) {
    log.warn("No plan window to show");
    return;
  }
  keepPopover("plan");
  const header = registry.get("header");
  if (!header) {
    log.warn("No header to place the plan window under");
    return;
  }
  const spot = planSpot({
    header: header.getBounds(),
    plan: win.getBounds(),
    screen: workAreaOf(header),
  });
  win.setPosition(spot.x, spot.y);
  fadeIn({
    win,
    present: () => {
      win.showInactive();
      win.setAlwaysOnTop(true);
      win.moveTop();
    },
  });
}

export function showScreenshot({
  image,
  position,
}: {
  image: string;
  position?: Point | undefined;
}) {
  const present = (win: BrowserWindow) => {
    if (position) win.setBounds({ ...position, ...SCREENSHOT_SIZE });
    fadeIn({ win, present: () => raise(win) });
  };
  const open = registry.get("screenshot");
  if (open) {
    keepPopover("screenshot");
    send({ window: "screenshot", channel: "screenshot:data", args: [image] });
    present(open);
    return;
  }
  const header = registry.get("header");
  if (!header) return;
  const win = featureWindow({ name: "screenshot", header });
  win.webContents.once("did-finish-load", () => {
    if (!win.isDestroyed())
      sendEvent({
        webContents: win.webContents,
        channel: "screenshot:data",
        args: [image],
      });
  });
  setTimeout(() => {
    const painted = registry.get("screenshot");
    if (painted) present(painted);
  }, SCREENSHOT_PAINT_MS);
}

let offered: StrandedSession | null = null;

export function showRecoveryToast({
  session,
  headerBounds,
}: {
  session: StrandedSession;
  headerBounds?: Rectangle | undefined;
}) {
  offered = session;
  const present = (win: BrowserWindow) => {
    const header = headerBounds ?? registry.get("header")?.getBounds();
    if (header) win.setBounds(toastFrame({ header }));
    sendEvent({
      webContents: win.webContents,
      channel: "recovery:show-toast",
      args: [session],
    });
    raise(win);
  };
  const open = registry.get("recoveryToast");
  if (open) {
    present(open);
    return;
  }
  const header = registry.get("header");
  if (!header) return;
  const win = featureWindow({ name: "recoveryToast", header });
  win.webContents.once("did-finish-load", () => {
    if (!win.isDestroyed() && offered === session) present(win);
  });
}

export function hideRecoveryToast() {
  offered = null;
  registry.get("recoveryToast")?.hide();
}

export function headerBounds(): Rectangle {
  return (
    registry.get("header")?.getBounds() ?? { x: 0, y: 0, width: 0, height: 0 }
  );
}

export function dragHeaderTo(point: Point) {
  const header = registry.get("header");
  if (!header) return;
  const spot = keptOnScreen({
    point,
    size: header.getBounds(),
    screen: workAreaOf(header),
  });
  header.setPosition(spot.x, spot.y);
}

export function resizeHeader(size: Size) {
  const header = registry.get("header");
  if (!header) return;
  const frame = motion.headingTo({ win: header }) ?? header.getBounds();
  const to = resizedHeader({
    header: frame,
    size,
    screen: displayAt(frame).workArea,
  });
  resizeTo({ win: header, to });
}

function slideHeaderTo({
  header,
  point,
}: {
  header: BrowserWindow;
  point: Point;
}) {
  const to = { ...header.getBounds(), ...point };
  motion.slide({
    win: header,
    to,
    onDone: () => followHeader({ animate: true }),
  });
  placePanels({
    frames: panelTargets({ shown: shownPanels() }),
    animate: true,
  });
}

export function stepHeader(direction: Direction) {
  const header = registry.get("header");
  if (!header) return;
  const from = header.getBounds();
  const point = steppedHeader({
    header: from,
    direction,
    screen: workAreaOf(header),
  });
  motion.place({ win: header, to: { ...from, ...point } });
  placePanels({
    frames: panelTargets({ shown: shownPanels() }),
    animate: false,
  });
}

function snapHeader(direction: Direction) {
  const header = registry.get("header");
  if (!header) return;
  const from = header.getBounds();
  const point = snappedHeader({
    header: from,
    direction,
    screen: workAreaOf(header),
  });
  motion.place({ win: header, to: { ...from, ...point } });
  followHeader({ animate: false });
}

function spotOnDisplay({
  header,
  id,
}: {
  header: BrowserWindow;
  id: number;
}): Point | null {
  const target = screen.getAllDisplays().find((display) => display.id === id);
  if (!target) return null;
  const frame = header.getBounds();
  const current = displayAt(frame);
  if (current.id === target.id) return { x: frame.x, y: frame.y };
  return carriedToScreen({
    frame,
    from: current.workArea,
    to: target.workArea,
  });
}

export function moveHeaderToDisplay(id: number): Outcome {
  try {
    const header = registry.get("header");
    const point = header ? spotOnDisplay({ header, id }) : null;
    if (header && point) slideHeaderTo({ header, point });
    return { success: true };
  } catch (err) {
    log.error({ err, displayId: id }, "Failed to move to display");
    return failure(err);
  }
}

export function displayList(): DisplayList {
  try {
    const primaryId = screen.getPrimaryDisplay().id;
    const header = registry.get("header");
    return {
      currentDisplayId: (header
        ? displayAt(header.getBounds())
        : screen.getPrimaryDisplay()
      ).id,
      displays: screen.getAllDisplays().map((display, index) => ({
        id: display.id,
        name: `Monitor ${index + 1}${display.id === primaryId ? " (Primary)" : ""}`,
        isPrimary: display.id === primaryId,
        bounds: display.bounds,
        workArea: display.workArea,
        scaleFactor: display.scaleFactor,
      })),
    };
  } catch (err) {
    log.error({ err }, "Failed to list displays");
    return { currentDisplayId: null, displays: [] };
  }
}

export function followDisplays() {
  screen.on("display-removed", (_event, removed) => {
    log.info({ displayId: removed.id }, "Display removed");
    const header = registry.get("header");
    if (!header || displayAt(header.getBounds()).id !== removed.id) return;
    const point = spotOnDisplay({ header, id: screen.getPrimaryDisplay().id });
    if (!point) return;
    header.setPosition(point.x, point.y, false);
    followHeader({ animate: false });
  });
  screen.on("display-metrics-changed", () => followHeader({ animate: false }));
}

export function openOverlay(overlayHooks: OverlayHooks) {
  hooks = overlayHooks;
  const header = buildWindow({
    name: "header",
    options: startingHeader({ screen: screen.getPrimaryDisplay().workArea }),
  });
  header.on("moved", () => {
    followHeader({ animate: false });
  });
  header.on("resize", () => followHeader({ animate: false }));
  header.webContents.once("dom-ready", () => hooks?.registerShortcuts());
  if (headerKind === "main")
    for (const name of MAIN_WINDOWS) featureWindow({ name, header });
}

export function setHeaderKind(kind: HeaderKind) {
  log.info({ kind }, "Header state changed");
  headerKind = kind;
  const header = registry.get("header");
  if (kind !== "main") closeFeatureWindows();
  else if (header)
    for (const name of MAIN_WINDOWS) featureWindow({ name, header });
  hooks?.registerShortcuts();
}

export const contentProtection = {
  isOn: (): boolean => contentProtected,
  toggle(): boolean {
    contentProtected = !contentProtected;
    log.info({ enabled: contentProtected }, "Content protection toggled");
    for (const name of registry.names())
      registry.get(name)?.setContentProtection(contentProtected);
    return contentProtected;
  },
};

function toggleAllVisibility({ visible }: { visible: boolean }) {
  const header = registry.get("header");
  if (!header || header.isVisible() === visible) return;
  if (visible) {
    const { listen, ask } = shownPanels();
    placePanels({
      frames: panelTargets({
        shown: {
          listen: listen || shownBeforeHide.includes("listen"),
          ask: ask || shownBeforeHide.includes("ask"),
        },
      }),
      animate: false,
    });
    for (const name of shownBeforeHide) {
      const win = registry.get(name);
      if (!win) continue;
      win.show();
      tellHeaderShown({ window: name, shown: true });
    }
    return;
  }
  shownBeforeHide = registry
    .names()
    .filter((name) => isShown(registry.get(name)));
  for (const name of shownBeforeHide) {
    if (name === "header") continue;
    registry.get(name)?.hide();
    tellHeaderShown({ window: name, shown: false });
  }
  header.hide();
}

function focus({ window }: { window: WindowName }): boolean {
  const win = registry.get(window);
  if (!win) return false;
  if (win.isMinimized()) win.restore();
  win.focus();
  return true;
}

export const windows = {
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
  openWindowNames: (): WindowName[] => registry.names(),
  isOpen: ({ window }: { window: WindowName }): boolean =>
    registry.get(window) !== null,
  isVisible: ({ window }: { window: WindowName }): boolean =>
    isShown(registry.get(window)),
  setVisibility,
  hideRecoveryToast,
  toggleAllVisibility,
  moveStep: ({ direction }: { direction: Direction }): void =>
    stepHeader(direction),
  moveToEdge: ({ direction }: { direction: Direction }): void =>
    snapHeader(direction),
  appDisplayId(): number | null {
    const ask = registry.get("ask");
    const anchor = ask && isShown(ask) ? ask : registry.get("header");
    return anchor ? displayAt(anchor.getBounds()).id : null;
  },
  focus,
  focusApp: (): boolean =>
    focus({ window: "header" }) ||
    registry.names().some((window) => focus({ window })),
  loadUrl: ({ window, url }: { window: WindowName; url: string }): void => {
    const win = registry.get(window);
    if (win) void win.webContents.loadURL(url);
  },
  reload: ({ window }: { window: WindowName }): void =>
    registry.get(window)?.webContents.reloadIgnoringCache(),
  setIgnoreMouseEvents: ({
    window,
    ignore,
  }: {
    window: WindowName;
    ignore: boolean;
  }): void =>
    registry.get(window)?.setIgnoreMouseEvents(ignore, { forward: true }),
  destroyAll(): void {
    for (const window of registry.names()) {
      log.info({ window }, "Destroying window");
      registry.get(window)?.destroy();
    }
  },
};

export type Windows = typeof windows;
export type { Direction, WindowName };
