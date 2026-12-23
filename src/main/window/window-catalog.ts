import type { BrowserWindowConstructorOptions, WebPreferences } from "electron";
import { PANEL_HEIGHT } from "@/shared/panel-height";
import type { WindowName } from "@/shared/window-name";

export type WindowSpec = {
  entry: string;
  parent: "header" | null;
  devTools: boolean;
  options: Omit<BrowserWindowConstructorOptions, "parent" | "webPreferences">;
  webPreferences?: WebPreferences;
};

const CHROME = {
  frame: false,
  transparent: true,
  hasShadow: false,
  skipTaskbar: true,
  hiddenInMissionControl: true,
  resizable: false,
} satisfies BrowserWindowConstructorOptions;

const FEATURE = { ...CHROME, show: false };

export const HEADER_SIZE = { width: 353, height: 47 };

export const WINDOW_CATALOG: Record<WindowName, WindowSpec> = {
  header: {
    entry: "header",
    parent: null,
    devTools: true,
    options: {
      ...CHROME,
      ...HEADER_SIZE,
      alwaysOnTop: true,
      focusable: true,
      acceptFirstMouse: true,
      useContentSize: true,
      disableAutoHideCursor: true,
    },
    webPreferences: {
      backgroundThrottling: false,
      webSecurity: false,
      experimentalFeatures: false,
    },
  },
  listen: {
    entry: "listen",
    parent: "header",
    devTools: true,
    options: {
      ...FEATURE,
      width: 400,
      height: PANEL_HEIGHT.listen.min,
      minWidth: 400,
      maxWidth: 400,
      minHeight: PANEL_HEIGHT.listen.min,
      resizable: true,
    },
  },
  ask: {
    entry: "ask",
    parent: "header",
    devTools: true,
    options: { ...FEATURE, width: 750 },
  },
  settings: {
    entry: "settings",
    parent: null,
    devTools: true,
    options: { ...FEATURE, width: 340, height: 440 },
  },
  plan: {
    entry: "plan",
    parent: "header",
    devTools: true,
    options: { ...FEATURE, width: 280, height: 160 },
  },
  screenshot: {
    entry: "screenshot",
    parent: null,
    devTools: true,
    options: {
      ...FEATURE,
      width: 400,
      height: 300,
      minWidth: 250,
      minHeight: 150,
      alwaysOnTop: true,
    },
  },
  recoveryToast: {
    entry: "recovery-toast",
    parent: null,
    devTools: false,
    options: { ...FEATURE, width: 270, height: 125, alwaysOnTop: true },
  },
};
