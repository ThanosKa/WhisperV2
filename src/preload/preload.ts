import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { readApiBaseUrlArgument } from "@/shared/preload-arguments";
import type {
  EventArgs,
  EventChannel,
  InvokeArgs,
  InvokeChannel,
  InvokeResult,
  ListenButtonText,
  RecoveryAction,
  SendArgs,
  SendChannel,
} from "@/shared/ipc";

function invoke<C extends InvokeChannel>({
  channel,
  args,
}: {
  channel: C;
  args: InvokeArgs[C];
}): Promise<InvokeResult[C]> {
  return ipcRenderer.invoke(channel, ...args);
}

function send<C extends SendChannel>({
  channel,
  args,
}: {
  channel: C;
  args: SendArgs[C];
}): void {
  ipcRenderer.send(channel, ...args);
}

function on<C extends EventChannel>({
  channel,
  listener,
}: {
  channel: C;
  listener: (...args: EventArgs[C]) => void;
}): () => void {
  const registered: (event: IpcRendererEvent, ...args: EventArgs[C]) => void = (
    _event,
    ...args
  ) => listener(...args);
  ipcRenderer.on(channel, registered);
  return () => {
    ipcRenderer.removeListener(channel, registered);
  };
}

const adjustWindowHeight = ({
  winName,
  height,
}: {
  winName: string;
  height: number;
}) =>
  invoke({ channel: "adjust-window-height", args: [{ winName, height }] });

const api = {
  platform: {
    isLinux: process.platform === "linux",
    isMacOS: process.platform === "darwin",
    isWindows: process.platform === "win32",
    platform: process.platform,
  },

  env: {
    API_BASE_URL: readApiBaseUrlArgument(process.argv) ?? "",
  },

  common: {
    getCurrentUser: () => invoke({ channel: "get-current-user", args: [] }),
    startWebappAuth: () => invoke({ channel: "start-webapp-auth", args: [] }),
    resetAuthState: () => invoke({ channel: "reset-auth-state", args: [] }),

    quitApplication: () => invoke({ channel: "quit-application", args: [] }),
    openExternal: (url: string) =>
      invoke({ channel: "open-external", args: [url] }),
  },


  events: { on },

  recovery: {
    handleAction: ({
      action,
      sessionId,
    }: {
      action: RecoveryAction;
      sessionId: InvokeArgs["listen:handleRecoveryAction"][1];
    }) =>
      invoke({
        channel: "listen:handleRecoveryAction",
        args: [action, sessionId],
      }),
    showToast: ({
      sessionInfo,
      headerBounds,
    }: {
      sessionInfo: InvokeArgs["recovery-toast:show"][0];
      headerBounds: InvokeArgs["recovery-toast:show"][1];
    }) =>
      invoke({
        channel: "recovery-toast:show",
        args: [sessionInfo, headerBounds],
      }),
  },

  plan: {
    cancelHide: () => send({ channel: "cancel-hide-plan-window", args: [] }),
    hide: () => send({ channel: "hide-plan-window", args: [] }),
    setVisible: ({ visible }: { visible: boolean }) =>
      send({ channel: "window:showPlanWindow", args: [{ visible }] }),
  },

  settings: {
    show: () => send({ channel: "show-settings-window", args: [] }),
    cancelHide: () =>
      send({ channel: "cancel-hide-settings-window", args: [] }),
    hide: () => send({ channel: "hide-settings-window", args: [] }),
    getAppVersion: () =>
      invoke({ channel: "settings:get-app-version", args: [] }),
    checkForUpdates: () =>
      invoke({ channel: "app:check-for-updates", args: [] }),
    installUpdate: () => invoke({ channel: "app:install-update", args: [] }),
    getContentProtectionStatus: () =>
      invoke({ channel: "get-content-protection-status", args: [] }),
    toggleContentProtection: () =>
      invoke({ channel: "toggle-content-protection", args: [] }),
    getCurrentShortcuts: () =>
      invoke({ channel: "settings:getCurrentShortcuts", args: [] }),
    getDisplays: () => invoke({ channel: "get-displays", args: [] }),
    moveToDisplay: ({ displayId }: { displayId: number }) =>
      invoke({ channel: "move-to-display", args: [displayId] }),
    moveWindowStep: ({
      direction,
    }: {
      direction: InvokeArgs["move-window-step"][0];
    }) => invoke({ channel: "move-window-step", args: [direction] }),
    openPersonalizePage: () =>
      invoke({ channel: "open-personalize-page", args: [] }),
    openDbPath: () => invoke({ channel: "settings:open-db-path", args: [] }),
    showPermissionOnboarding: () =>
      invoke({ channel: "header:force-show-permission", args: [] }),
    signOut: () => invoke({ channel: "sign-out", args: [] }),
  },

  screenshot: {
    cancelHide: () =>
      send({ channel: "cancel-hide-screenshot-window", args: [] }),
    hide: () => send({ channel: "hide-screenshot-window", args: [] }),
    show: ({ base64Data, position }: SendArgs["show-screenshot-window"][0]) =>
      send({
        channel: "show-screenshot-window",
        args: [{ base64Data, position }],
      }),
  },

  audio: {
    sendMicAudio: ({ data, mimeType }: InvokeArgs["listen:sendMicAudio"][0]) =>
      invoke({ channel: "listen:sendMicAudio", args: [{ data, mimeType }] }),
    sendSystemAudio: ({
      data,
      mimeType,
    }: InvokeArgs["listen:sendSystemAudio"][0]) =>
      invoke({ channel: "listen:sendSystemAudio", args: [{ data, mimeType }] }),
    startMacosSystemAudio: () =>
      invoke({ channel: "listen:startMacosSystemAudio", args: [] }),
    stopMacosSystemAudio: () =>
      invoke({ channel: "listen:stopMacosSystemAudio", args: [] }),
    isSessionActive: () =>
      invoke({ channel: "listen:isSessionActive", args: [] }),
  },

  header: {
    getPosition: () => invoke({ channel: "get-header-position", args: [] }),
    moveTo: ({ x, y }: { x: number; y: number }) =>
      invoke({ channel: "move-header-to", args: [x, y] }),
    resize: ({ width, height }: InvokeArgs["resize-header-window"][0]) =>
      invoke({ channel: "resize-header-window", args: [{ width, height }] }),
    notifyState: ({ state }: { state: SendArgs["header-state-changed"][0] }) =>
      send({ channel: "header-state-changed", args: [state] }),
  },

  auth: {
    notifyStarted: () => send({ channel: "auth-started", args: [] }),
  },

  permissions: {
    check: () => invoke({ channel: "check-system-permissions", args: [] }),
    requestMicrophone: () =>
      invoke({ channel: "request-microphone-permission", args: [] }),
    openSystemPreferences: ({
      pane,
    }: {
      pane: InvokeArgs["open-system-preferences"][0];
    }) => invoke({ channel: "open-system-preferences", args: [pane] }),
  },

  model: {
    reInitializeState: () =>
      invoke({ channel: "model:re-initialize-state", args: [] }),
  },

  listen: {
    changeSession: ({ buttonText }: { buttonText: ListenButtonText }) =>
      invoke({ channel: "listen:changeSession", args: [buttonText] }),
    isWindowVisible: () =>
      invoke({ channel: "window:is-visible", args: ["listen"] }),
    setWindowVisibility: ({ visible }: { visible: boolean }) =>
      invoke({
        channel: "window:set-visibility",
        args: [{ name: "listen", visible }],
      }),
    getStrandedSession: () =>
      invoke({ channel: "listen:getStrandedSession", args: [] }),
    adjustWindowHeight: ({ height }: { height: number }) =>
      adjustWindowHeight({ winName: "listen", height }),
    listAnalysisPresets: () =>
      invoke({ channel: "listen:listAnalysisPresets", args: [] }),
    getAnalysisPreset: () =>
      invoke({ channel: "listen:getAnalysisPreset", args: [] }),
    setAnalysisPreset: ({
      presetId,
    }: {
      presetId: InvokeArgs["listen:setAnalysisPreset"][0]["presetId"];
    }) => invoke({ channel: "listen:setAnalysisPreset", args: [{ presetId }] }),
    sendQuestionFromSummary: ({ text }: { text: string }) =>
      invoke({ channel: "ask:sendQuestionFromSummary", args: [text] }),
  },

  ask: {
    toggle: () => invoke({ channel: "ask:toggleAskButton", args: [] }),
    close: () => invoke({ channel: "ask:closeAskWindow", args: [] }),
    adjustWindowHeight: ({ height }: { height: number }) =>
      adjustWindowHeight({ winName: "ask", height }),
    sendQuestion: ({
      text,
      useScreenCapture,
      webSearchEnabled,
    }: {
      text: string;
      useScreenCapture: boolean;
      webSearchEnabled: boolean;
    }) =>
      invoke({
        channel: "ask:sendQuestionFromAsk",
        args: [text, useScreenCapture, webSearchEnabled],
      }),
    setUseScreenCapture: ({
      useScreenCapture,
    }: {
      useScreenCapture: boolean;
    }) =>
      invoke({ channel: "ask:setUseScreenCapture", args: [useScreenCapture] }),
    interruptStream: () => invoke({ channel: "ask:interruptStream", args: [] }),
  },

  shortcuts: {
    toggleAllWindowsVisibility: () =>
      invoke({ channel: "shortcut:toggleAllWindowsVisibility", args: [] }),
  },
};

export type WhisperApi = typeof api;

contextBridge.exposeInMainWorld("api", api);
