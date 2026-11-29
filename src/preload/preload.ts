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

type Listener<C extends EventChannel> = (
  event: IpcRendererEvent,
  ...args: EventArgs[C]
) => void;

function listen<C extends EventChannel>({
  channel,
  listener,
}: {
  channel: C;
  listener: Listener<C>;
}): void {
  ipcRenderer.on(channel, listener);
}

function unlisten<C extends EventChannel>({
  channel,
  listener,
}: {
  channel: C;
  listener: Listener<C>;
}): void {
  ipcRenderer.removeListener(channel, listener);
}

function unlistenAll(channel: EventChannel): void {
  ipcRenderer.removeAllListeners(channel);
}

function listenToPayload<
  C extends
    | "app:update-available"
    | "app:update-downloaded"
    | "app:update-not-available"
    | "app:update-error",
>({
  channel,
  callback,
}: {
  channel: C;
  callback: (...args: EventArgs[C]) => void;
}): void {
  ipcRenderer.on(channel, (_event: IpcRendererEvent, ...args: EventArgs[C]) =>
    callback(...args),
  );
}

const adjustWindowHeight = ({
  winName,
  height,
}: {
  winName: string;
  height: number;
}) => invoke({ channel: "adjust-window-height", args: [{ winName, height }] });
const handleRecoveryAction = ({
  action,
  sessionId,
}: {
  action: RecoveryAction;
  sessionId: string;
}) =>
  invoke({ channel: "listen:handleRecoveryAction", args: [action, sessionId] });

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

    onUserStateChanged: (callback: Listener<"user-state-changed">) =>
      listen({ channel: "user-state-changed", listener: callback }),
    removeOnUserStateChanged: (callback: Listener<"user-state-changed">) =>
      unlisten({ channel: "user-state-changed", listener: callback }),
  },

  headerController: {
    sendHeaderStateChanged: (state: string) =>
      send({ channel: "header-state-changed", args: [state] }),
    reInitializeModelState: () =>
      invoke({ channel: "model:re-initialize-state", args: [] }),

    resizeHeaderWindow: (dimensions: { width: number; height: number }) =>
      invoke({ channel: "resize-header-window", args: [dimensions] }),

    checkSystemPermissions: () =>
      invoke({ channel: "check-system-permissions", args: [] }),

    onUserStateChanged: (callback: Listener<"user-state-changed">) =>
      listen({ channel: "user-state-changed", listener: callback }),
    removeOnUserStateChanged: (callback: Listener<"user-state-changed">) =>
      unlisten({ channel: "user-state-changed", listener: callback }),
    onAuthFailed: (callback: Listener<"auth-failed">) =>
      listen({ channel: "auth-failed", listener: callback }),
    removeOnAuthFailed: (callback: Listener<"auth-failed">) =>
      unlisten({ channel: "auth-failed", listener: callback }),
    onAuthStarted: (callback: Listener<"auth-started">) =>
      listen({ channel: "auth-started", listener: callback }),
    removeOnAuthStarted: (callback: Listener<"auth-started">) =>
      unlisten({ channel: "auth-started", listener: callback }),
    sendAuthStarted: () => send({ channel: "auth-started", args: [] }),

    onForceShowPermission: (
      callback: Listener<"header:force-show-permission">,
    ) =>
      listen({ channel: "header:force-show-permission", listener: callback }),
    removeOnForceShowPermission: (
      callback: Listener<"header:force-show-permission">,
    ) =>
      unlisten({ channel: "header:force-show-permission", listener: callback }),
  },

  mainHeader: {
    getHeaderPosition: () =>
      invoke({ channel: "get-header-position", args: [] }),
    moveHeaderTo: (x: number, y: number) =>
      invoke({ channel: "move-header-to", args: [x, y] }),
    sendHeaderAnimationFinished: (state: "hidden" | "visible") =>
      send({ channel: "header-animation-finished", args: [state] }),

    cancelHideSettingsWindow: () =>
      send({ channel: "cancel-hide-settings-window", args: [] }),
    showSettingsWindow: () =>
      send({ channel: "show-settings-window", args: [] }),
    hideSettingsWindow: () =>
      send({ channel: "hide-settings-window", args: [] }),

    sendListenButtonClick: (listenButtonText: ListenButtonText) =>
      invoke({ channel: "listen:changeSession", args: [listenButtonText] }),
    sendAskButtonClick: () =>
      invoke({ channel: "ask:toggleAskButton", args: [] }),
    sendToggleAllWindowsVisibility: () =>
      invoke({ channel: "shortcut:toggleAllWindowsVisibility", args: [] }),
    getCurrentShortcuts: () =>
      invoke({ channel: "settings:getCurrentShortcuts", args: [] }),

    onListenChangeSessionResult: (
      callback: Listener<"listen:changeSessionResult">,
    ) => listen({ channel: "listen:changeSessionResult", listener: callback }),
    removeOnListenChangeSessionResult: (
      callback: Listener<"listen:changeSessionResult">,
    ) =>
      unlisten({ channel: "listen:changeSessionResult", listener: callback }),

    showPlanWindow: (visible: boolean) =>
      send({ channel: "window:showPlanWindow", args: [{ visible }] }),

    setListenWindowVisibility: (visible: boolean) =>
      invoke({
        channel: "window:set-visibility",
        args: [{ name: "listen", visible }],
      }),
    isListenWindowVisible: () =>
      invoke({ channel: "window:is-visible", args: ["listen"] }),
    onListenWindowVisibilityChanged: (
      callback: Listener<"listen-window-visibility">,
    ) => listen({ channel: "listen-window-visibility", listener: callback }),
    removeOnListenWindowVisibilityChanged: (
      callback: Listener<"listen-window-visibility">,
    ) => unlisten({ channel: "listen-window-visibility", listener: callback }),

    handleRecoveryAction,
    onStrandedSessionDetected: (
      callback: Listener<"listen:stranded-session-detected">,
    ) =>
      listen({
        channel: "listen:stranded-session-detected",
        listener: callback,
      }),
    removeOnStrandedSessionDetected: (
      callback: Listener<"listen:stranded-session-detected">,
    ) =>
      unlisten({
        channel: "listen:stranded-session-detected",
        listener: callback,
      }),
    getStrandedSession: () =>
      invoke({ channel: "listen:getStrandedSession", args: [] }),
    showRecoveryToast: (...args: InvokeArgs["recovery-toast:show"]) =>
      invoke({ channel: "recovery-toast:show", args }),

    onSttQuotaExceeded: (callback: Listener<"stt:quotaExceeded">) =>
      listen({ channel: "stt:quotaExceeded", listener: callback }),
    removeOnSttQuotaExceeded: (callback: Listener<"stt:quotaExceeded">) =>
      unlisten({ channel: "stt:quotaExceeded", listener: callback }),
  },

  recoveryToast: {
    onShow: (callback: Listener<"recovery-toast:show">) =>
      listen({ channel: "recovery-toast:show", listener: callback }),
    removeOnShow: () => unlistenAll("recovery-toast:show"),
    onHide: (callback: Listener<"recovery-toast:hide">) =>
      listen({ channel: "recovery-toast:hide", listener: callback }),
    removeOnHide: () => unlistenAll("recovery-toast:hide"),
    handleRecoveryAction,
  },

  quota: {
    onUpdate: (callback: Listener<"quota:update">) =>
      listen({ channel: "quota:update", listener: callback }),
    removeOnUpdate: (callback: Listener<"quota:update">) =>
      unlisten({ channel: "quota:update", listener: callback }),
    removeAll: () => unlistenAll("quota:update"),
  },

  permissionHeader: {
    checkSystemPermissions: () =>
      invoke({ channel: "check-system-permissions", args: [] }),
    requestMicrophonePermission: () =>
      invoke({ channel: "request-microphone-permission", args: [] }),
    openSystemPreferences: (preference: string) =>
      invoke({ channel: "open-system-preferences", args: [preference] }),
  },

  whisperApp: {
    onClickThroughToggled: (callback: Listener<"click-through-toggled">) =>
      listen({ channel: "click-through-toggled", listener: callback }),
    removeOnClickThroughToggled: (
      callback: Listener<"click-through-toggled">,
    ) => unlisten({ channel: "click-through-toggled", listener: callback }),
    removeAllClickThroughListeners: () => unlistenAll("click-through-toggled"),
  },

  askView: {
    closeAskWindow: () => invoke({ channel: "ask:closeAskWindow", args: [] }),
    adjustWindowHeight,

    sendMessage: (
      text: string,
      useScreenCapture = true,
      webSearchEnabled = false,
    ) =>
      invoke({
        channel: "ask:sendQuestionFromAsk",
        args: [text, useScreenCapture, webSearchEnabled],
      }),
    setUseScreenCapture: (value: boolean) =>
      invoke({ channel: "ask:setUseScreenCapture", args: [value] }),
    interruptStream: () => invoke({ channel: "ask:interruptStream", args: [] }),

    showScreenshotWindow: (
      base64Data: string,
      position?: { x: number; y: number },
    ) =>
      send({
        channel: "show-screenshot-window",
        args: [{ base64Data, position }],
      }),
    hideScreenshotWindow: () =>
      send({ channel: "hide-screenshot-window", args: [] }),

    onAskStateUpdate: (callback: Listener<"ask:stateUpdate">) =>
      listen({ channel: "ask:stateUpdate", listener: callback }),
    removeOnAskStateUpdate: (callback: Listener<"ask:stateUpdate">) =>
      unlisten({ channel: "ask:stateUpdate", listener: callback }),

    onAskStreamError: (callback: Listener<"ask-response-stream-error">) =>
      listen({ channel: "ask-response-stream-error", listener: callback }),
    removeOnAskStreamError: (callback: Listener<"ask-response-stream-error">) =>
      unlisten({ channel: "ask-response-stream-error", listener: callback }),

    onShowTextInput: (callback: Listener<"ask:showTextInput">) =>
      listen({ channel: "ask:showTextInput", listener: callback }),
    removeOnShowTextInput: (callback: Listener<"ask:showTextInput">) =>
      unlisten({ channel: "ask:showTextInput", listener: callback }),
  },

  listenView: {
    adjustWindowHeight,
    onForceHeightRecalc: (callback: Listener<"force-height-recalc">) =>
      listen({ channel: "force-height-recalc", listener: callback }),

    listAnalysisPresets: () =>
      invoke({ channel: "listen:listAnalysisPresets", args: [] }),
    getAnalysisPreset: () =>
      invoke({ channel: "listen:getAnalysisPreset", args: [] }),
    setAnalysisPreset: (payload: InvokeArgs["listen:setAnalysisPreset"][0]) =>
      invoke({ channel: "listen:setAnalysisPreset", args: [payload] }),

    onSessionStateChanged: (callback: Listener<"session-state-changed">) =>
      listen({ channel: "session-state-changed", listener: callback }),
    removeOnSessionStateChanged: (
      callback: Listener<"session-state-changed">,
    ) => unlisten({ channel: "session-state-changed", listener: callback }),
    onSyncConversationHistory: (
      callback: Listener<"listen:sync-conversation-history">,
    ) =>
      listen({
        channel: "listen:sync-conversation-history",
        listener: callback,
      }),
    removeOnSyncConversationHistory: (
      callback: Listener<"listen:sync-conversation-history">,
    ) =>
      unlisten({
        channel: "listen:sync-conversation-history",
        listener: callback,
      }),
    onPresetsUpdated: (callback: Listener<"presets-updated">) =>
      listen({ channel: "presets-updated", listener: callback }),
    removeOnPresetsUpdated: (callback: Listener<"presets-updated">) =>
      unlisten({ channel: "presets-updated", listener: callback }),
  },

  sttView: {
    onSttUpdate: (callback: Listener<"stt-update">) =>
      listen({ channel: "stt-update", listener: callback }),
    removeOnSttUpdate: (callback: Listener<"stt-update">) =>
      unlisten({ channel: "stt-update", listener: callback }),

    onSttQuotaExceeded: (callback: Listener<"stt:quotaExceeded">) =>
      listen({ channel: "stt:quotaExceeded", listener: callback }),
    removeOnSttQuotaExceeded: (callback: Listener<"stt:quotaExceeded">) =>
      unlisten({ channel: "stt:quotaExceeded", listener: callback }),
  },

  summaryView: {
    sendQuestionFromSummary: (text: string) =>
      invoke({ channel: "ask:sendQuestionFromSummary", args: [text] }),

    onSummaryUpdate: (callback: Listener<"summary-update">) =>
      listen({ channel: "summary-update", listener: callback }),
    removeOnSummaryUpdate: (callback: Listener<"summary-update">) =>
      unlisten({ channel: "summary-update", listener: callback }),
    removeAllSummaryUpdateListeners: () => unlistenAll("summary-update"),
  },

  settingsView: {
    getCurrentUser: () => invoke({ channel: "get-current-user", args: [] }),
    openPersonalizePage: () =>
      invoke({ channel: "open-personalize-page", args: [] }),
    startWebappAuth: () => invoke({ channel: "start-webapp-auth", args: [] }),
    signOut: () => invoke({ channel: "sign-out", args: [] }),

    openDbPath: () => invoke({ channel: "settings:open-db-path", args: [] }),

    getAutoUpdate: () =>
      invoke({ channel: "settings:get-auto-update", args: [] }),
    setAutoUpdate: (isEnabled: boolean) =>
      invoke({ channel: "settings:set-auto-update", args: [isEnabled] }),
    getAppVersion: () =>
      invoke({ channel: "settings:get-app-version", args: [] }),
    checkForUpdates: () =>
      invoke({ channel: "app:check-for-updates", args: [] }),
    installUpdate: () => invoke({ channel: "app:install-update", args: [] }),
    onUpdateAvailable: (
      callback: (...args: EventArgs["app:update-available"]) => void,
    ) => listenToPayload({ channel: "app:update-available", callback }),
    onUpdateDownloaded: (
      callback: (...args: EventArgs["app:update-downloaded"]) => void,
    ) => listenToPayload({ channel: "app:update-downloaded", callback }),
    onUpdateNotAvailable: (
      callback: (...args: EventArgs["app:update-not-available"]) => void,
    ) => listenToPayload({ channel: "app:update-not-available", callback }),
    onUpdateError: (
      callback: (...args: EventArgs["app:update-error"]) => void,
    ) => listenToPayload({ channel: "app:update-error", callback }),
    removeUpdateListeners: () => {
      unlistenAll("app:update-available");
      unlistenAll("app:update-downloaded");
      unlistenAll("app:update-not-available");
      unlistenAll("app:update-error");
    },

    getContentProtectionStatus: () =>
      invoke({ channel: "get-content-protection-status", args: [] }),
    toggleContentProtection: () =>
      invoke({ channel: "toggle-content-protection", args: [] }),

    getCurrentShortcuts: () =>
      invoke({ channel: "settings:getCurrentShortcuts", args: [] }),

    moveWindowStep: (direction: InvokeArgs["move-window-step"][0]) =>
      invoke({ channel: "move-window-step", args: [direction] }),
    getDisplays: () => invoke({ channel: "get-displays", args: [] }),
    moveToDisplay: (displayId: number) =>
      invoke({ channel: "move-to-display", args: [displayId] }),
    cancelHideSettingsWindow: () =>
      send({ channel: "cancel-hide-settings-window", args: [] }),
    hideSettingsWindow: () =>
      send({ channel: "hide-settings-window", args: [] }),

    quitApplication: () => invoke({ channel: "quit-application", args: [] }),

    showPermissionOnboarding: () =>
      invoke({ channel: "header:force-show-permission", args: [] }),

    onUserStateChanged: (callback: Listener<"user-state-changed">) =>
      listen({ channel: "user-state-changed", listener: callback }),
    removeOnUserStateChanged: (callback: Listener<"user-state-changed">) =>
      unlisten({ channel: "user-state-changed", listener: callback }),
    onSettingsUpdated: (callback: Listener<"settings-updated">) =>
      listen({ channel: "settings-updated", listener: callback }),
    removeOnSettingsUpdated: (callback: Listener<"settings-updated">) =>
      unlisten({ channel: "settings-updated", listener: callback }),
    onPresetsUpdated: (callback: Listener<"presets-updated">) =>
      listen({ channel: "presets-updated", listener: callback }),
    removeOnPresetsUpdated: (callback: Listener<"presets-updated">) =>
      unlisten({ channel: "presets-updated", listener: callback }),
  },

  screenshotView: {
    cancelHideScreenshotWindow: () =>
      send({ channel: "cancel-hide-screenshot-window", args: [] }),
    hideScreenshotWindow: () =>
      send({ channel: "hide-screenshot-window", args: [] }),

    onScreenshotData: (callback: Listener<"screenshot:data">) =>
      listen({ channel: "screenshot:data", listener: callback }),
    removeOnScreenshotData: (callback: Listener<"screenshot:data">) =>
      unlisten({ channel: "screenshot:data", listener: callback }),
  },

  planView: {
    cancelHidePlanWindow: () =>
      send({ channel: "cancel-hide-plan-window", args: [] }),
    hidePlanWindow: () => send({ channel: "hide-plan-window", args: [] }),
  },

  listenCapture: {
    sendMicAudioContent: (data: InvokeArgs["listen:sendMicAudio"][0]) =>
      invoke({ channel: "listen:sendMicAudio", args: [data] }),
    sendSystemAudioContent: (data: InvokeArgs["listen:sendSystemAudio"][0]) =>
      invoke({ channel: "listen:sendSystemAudio", args: [data] }),
    startMacosSystemAudio: () =>
      invoke({ channel: "listen:startMacosSystemAudio", args: [] }),
    stopMacosSystemAudio: () =>
      invoke({ channel: "listen:stopMacosSystemAudio", args: [] }),

    isSessionActive: () =>
      invoke({ channel: "listen:isSessionActive", args: [] }),

    onSystemAudioData: (callback: Listener<"system-audio-data">) =>
      listen({ channel: "system-audio-data", listener: callback }),
    removeOnSystemAudioData: (callback: Listener<"system-audio-data">) =>
      unlisten({ channel: "system-audio-data", listener: callback }),
  },

  renderer: {
    onChangeListenCaptureState: (
      callback: Listener<"change-listen-capture-state">,
    ) => listen({ channel: "change-listen-capture-state", listener: callback }),
    removeOnChangeListenCaptureState: (
      callback: Listener<"change-listen-capture-state">,
    ) =>
      unlisten({ channel: "change-listen-capture-state", listener: callback }),
  },
};

export type WhisperApi = typeof api;

contextBridge.exposeInMainWorld("api", api);
