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
}) => invoke({ channel: "adjust-window-height", args: [{ winName, height }] });

const api = {
  platform: {
    isLinux: process.platform === "linux",
    isMacOS: process.platform === "darwin",
  },

  env: {
    API_BASE_URL: readApiBaseUrlArgument(process.argv) ?? "",
  },

  app: {
    quitApplication: () =>
      invoke({ channel: "app:quit-application", args: [] }),
    openExternal: (url: string) =>
      invoke({ channel: "app:open-external", args: [url] }),
  },

  events: { on },

  recovery: {
    handleAction: ({
      action,
      sessionId,
    }: {
      action: RecoveryAction;
      sessionId: InvokeArgs["recovery:handle-action"][1];
    }) =>
      invoke({
        channel: "recovery:handle-action",
        args: [action, sessionId],
      }),
    showToast: ({
      sessionInfo,
      headerBounds,
    }: {
      sessionInfo: InvokeArgs["recovery:show-toast"][0];
      headerBounds: InvokeArgs["recovery:show-toast"][1];
    }) =>
      invoke({
        channel: "recovery:show-toast",
        args: [sessionInfo, headerBounds],
      }),
  },

  plan: {
    cancelHide: () => send({ channel: "plan:cancel-hide", args: [] }),
    hide: () => send({ channel: "plan:hide", args: [] }),
    setVisible: ({ visible }: { visible: boolean }) =>
      send({ channel: "plan:set-visible", args: [{ visible }] }),
  },

  settings: {
    show: () => send({ channel: "settings:show", args: [] }),
    hide: () => send({ channel: "settings:hide", args: [] }),
    getAppVersion: () =>
      invoke({ channel: "settings:get-app-version", args: [] }),
    checkForUpdates: () =>
      invoke({ channel: "settings:check-for-updates", args: [] }),
    installUpdate: () =>
      invoke({ channel: "settings:install-update", args: [] }),
    getContentProtectionStatus: () =>
      invoke({ channel: "settings:get-content-protection-status", args: [] }),
    toggleContentProtection: () =>
      invoke({ channel: "settings:toggle-content-protection", args: [] }),
    getDisplays: () => invoke({ channel: "settings:get-displays", args: [] }),
    moveToDisplay: ({ displayId }: { displayId: number }) =>
      invoke({ channel: "settings:move-to-display", args: [displayId] }),
    moveWindowStep: ({
      direction,
    }: {
      direction: InvokeArgs["settings:move-window-step"][0];
    }) => invoke({ channel: "settings:move-window-step", args: [direction] }),
    openPersonalizePage: () =>
      invoke({ channel: "settings:open-personalize-page", args: [] }),
    openDataFolder: () =>
      invoke({ channel: "settings:open-data-folder", args: [] }),
    showPermissionOnboarding: () =>
      invoke({ channel: "settings:show-permission-onboarding", args: [] }),
    signOut: () => invoke({ channel: "settings:sign-out", args: [] }),
  },

  screenshot: {
    cancelHide: () => send({ channel: "screenshot:cancel-hide", args: [] }),
    hide: () => send({ channel: "screenshot:hide", args: [] }),
    show: ({ base64Data, position }: SendArgs["screenshot:show"][0]) =>
      send({
        channel: "screenshot:show",
        args: [{ base64Data, position }],
      }),
  },

  audio: {
    sendMicAudio: ({ data, mimeType }: InvokeArgs["audio:send-mic-audio"][0]) =>
      invoke({ channel: "audio:send-mic-audio", args: [{ data, mimeType }] }),
    sendSystemAudio: ({
      data,
      mimeType,
    }: InvokeArgs["audio:send-system-audio"][0]) =>
      invoke({
        channel: "audio:send-system-audio",
        args: [{ data, mimeType }],
      }),
    startMacosSystemAudio: () =>
      invoke({ channel: "audio:start-macos-system-audio", args: [] }),
    stopMacosSystemAudio: () =>
      invoke({ channel: "audio:stop-macos-system-audio", args: [] }),
    isSessionActive: () =>
      invoke({ channel: "audio:is-session-active", args: [] }),
  },

  header: {
    getPosition: () => invoke({ channel: "header:get-position", args: [] }),
    moveTo: ({ x, y }: { x: number; y: number }) =>
      invoke({ channel: "header:move-to", args: [x, y] }),
    resize: ({ width, height }: InvokeArgs["header:resize"][0]) =>
      invoke({ channel: "header:resize", args: [{ width, height }] }),
    notifyState: ({ state }: { state: SendArgs["header:notify-state"][0] }) =>
      send({ channel: "header:notify-state", args: [state] }),
  },

  auth: {
    getCurrentUser: () =>
      invoke({ channel: "auth:get-current-user", args: [] }),
    startWebappAuth: () =>
      invoke({ channel: "auth:start-webapp-auth", args: [] }),
    notifyStarted: () => send({ channel: "auth:notify-started", args: [] }),
  },

  permissions: {
    check: () => invoke({ channel: "permissions:check", args: [] }),
    requestMicrophone: () =>
      invoke({ channel: "permissions:request-microphone", args: [] }),
    openSystemPreferences: ({
      pane,
    }: {
      pane: InvokeArgs["permissions:open-system-preferences"][0];
    }) =>
      invoke({ channel: "permissions:open-system-preferences", args: [pane] }),
  },

  listen: {
    changeSession: ({ buttonText }: { buttonText: ListenButtonText }) =>
      invoke({ channel: "listen:change-session", args: [buttonText] }),
    isWindowVisible: () =>
      invoke({ channel: "listen:is-window-visible", args: ["listen"] }),
    setWindowVisibility: ({ visible }: { visible: boolean }) =>
      invoke({
        channel: "listen:set-window-visibility",
        args: [{ name: "listen", visible }],
      }),
    getStrandedSession: () =>
      invoke({ channel: "listen:get-stranded-session", args: [] }),
    adjustWindowHeight: ({ height }: { height: number }) =>
      adjustWindowHeight({ winName: "listen", height }),
    listAnalysisPresets: () =>
      invoke({ channel: "listen:list-analysis-presets", args: [] }),
    getAnalysisPreset: () =>
      invoke({ channel: "listen:get-analysis-preset", args: [] }),
    setAnalysisPreset: ({
      presetId,
    }: {
      presetId: InvokeArgs["listen:set-analysis-preset"][0]["presetId"];
    }) =>
      invoke({ channel: "listen:set-analysis-preset", args: [{ presetId }] }),
    sendQuestionFromSummary: ({ text }: { text: string }) =>
      invoke({ channel: "listen:send-question-from-summary", args: [text] }),
  },

  ask: {
    toggle: () => invoke({ channel: "ask:toggle", args: [] }),
    close: () => invoke({ channel: "ask:close", args: [] }),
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
        channel: "ask:send-question",
        args: [text, useScreenCapture, webSearchEnabled],
      }),
    setUseScreenCapture: ({
      useScreenCapture,
    }: {
      useScreenCapture: boolean;
    }) =>
      invoke({
        channel: "ask:set-use-screen-capture",
        args: [useScreenCapture],
      }),
    interruptStream: () =>
      invoke({ channel: "ask:interrupt-stream", args: [] }),
  },

  shortcuts: {
    toggleAllWindowsVisibility: () =>
      invoke({ channel: "shortcuts:toggle-all-windows-visibility", args: [] }),
  },
};

export type WhisperApi = typeof api;

contextBridge.exposeInMainWorld("api", api);
