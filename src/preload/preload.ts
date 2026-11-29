import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { readApiBaseUrlArgument } from '../shared/preloadArguments';
// Types only: the sandboxed preload cannot load zod, and main parses every payload anyway.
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
} from '../shared/ipc';

// Each wrapper takes its channel's arguments and result from the IPC list, so a renamed or
// reshaped channel fails type-check here.
function invoke<C extends InvokeChannel>({ channel, args }: { channel: C; args: InvokeArgs[C] }): Promise<InvokeResult[C]> {
    return ipcRenderer.invoke(channel, ...args);
}

function send<C extends SendChannel>({ channel, args }: { channel: C; args: SendArgs[C] }): void {
    ipcRenderer.send(channel, ...args);
}

type Listener<C extends EventChannel> = (event: IpcRendererEvent, ...args: EventArgs[C]) => void;

// The window's own function is registered, so the same function removes it again.
function listen<C extends EventChannel>({ channel, listener }: { channel: C; listener: Listener<C> }): void {
    ipcRenderer.on(channel, listener);
}

function unlisten<C extends EventChannel>({ channel, listener }: { channel: C; listener: Listener<C> }): void {
    ipcRenderer.removeListener(channel, listener);
}

function unlistenAll(channel: EventChannel): void {
    ipcRenderer.removeAllListeners(channel);
}

// For the React windows: main's payload goes to the listener without the IPC event, and the
// returned function removes this listener only. `useIpcEvent` (src/renderer/shared/hooks) calls it.
function on<C extends EventChannel>({ channel, listener }: { channel: C; listener: (...args: EventArgs[C]) => void }): () => void {
    const registered = (_event: IpcRendererEvent, ...args: EventArgs[C]) => listener(...args);
    ipcRenderer.on(channel, registered);
    return () => {
        ipcRenderer.removeListener(channel, registered);
    };
}

// Two windows call this under the same name.
const adjustWindowHeight = (winName: string, height: number) => invoke({ channel: 'adjust-window-height', args: [{ winName, height }] });

const api = {
    // Platform information for renderer processes
    platform: {
        isLinux: process.platform === 'linux',
        isMacOS: process.platform === 'darwin',
        isWindows: process.platform === 'win32',
        platform: process.platform,
    },

    // Main's parsed API_BASE_URL, passed in the window arguments (src/shared/preloadArguments.ts)
    env: {
        API_BASE_URL: readApiBaseUrlArgument(process.argv) ?? '',
    },

    // Common utilities used across multiple components
    common: {
        // User & Auth
        getCurrentUser: () => invoke({ channel: 'get-current-user', args: [] }),
        startWebappAuth: () => invoke({ channel: 'start-webapp-auth', args: [] }),
        resetAuthState: () => invoke({ channel: 'reset-auth-state', args: [] }),

        // App Control
        quitApplication: () => invoke({ channel: 'quit-application', args: [] }),
        openExternal: (url: string) => invoke({ channel: 'open-external', args: [url] }),
    },

    // Quota/usage updates broadcast from main process
    quota: {
        onUpdate: (callback: Listener<'quota:update'>) => listen({ channel: 'quota:update', listener: callback }),
        removeOnUpdate: (callback: Listener<'quota:update'>) => unlisten({ channel: 'quota:update', listener: callback }),
        removeAll: () => unlistenAll('quota:update'),
    },

    // src/renderer/app/WhisperApp.js
    whisperApp: {
        // Listeners
        onClickThroughToggled: (callback: Listener<'click-through-toggled'>) => listen({ channel: 'click-through-toggled', listener: callback }),
        removeOnClickThroughToggled: (callback: Listener<'click-through-toggled'>) =>
            unlisten({ channel: 'click-through-toggled', listener: callback }),
        removeAllClickThroughListeners: () => unlistenAll('click-through-toggled'),
    },

    // src/renderer/ask/AskView.js
    askView: {
        // Window Management
        closeAskWindow: () => invoke({ channel: 'ask:closeAskWindow', args: [] }),
        adjustWindowHeight,

        // Message Handling
        sendMessage: (text: string, useScreenCapture = true, webSearchEnabled = false) =>
            invoke({ channel: 'ask:sendQuestionFromAsk', args: [text, useScreenCapture, webSearchEnabled] }),
        setUseScreenCapture: (value: boolean) => invoke({ channel: 'ask:setUseScreenCapture', args: [value] }),
        interruptStream: () => invoke({ channel: 'ask:interruptStream', args: [] }),

        // Screenshot window management
        showScreenshotWindow: (base64Data: string, position?: { x: number; y: number }) =>
            send({ channel: 'show-screenshot-window', args: [{ base64Data, position }] }),
        hideScreenshotWindow: () => send({ channel: 'hide-screenshot-window', args: [] }),

        // Listeners
        onAskStateUpdate: (callback: Listener<'ask:stateUpdate'>) => listen({ channel: 'ask:stateUpdate', listener: callback }),
        removeOnAskStateUpdate: (callback: Listener<'ask:stateUpdate'>) => unlisten({ channel: 'ask:stateUpdate', listener: callback }),

        onAskStreamError: (callback: Listener<'ask-response-stream-error'>) => listen({ channel: 'ask-response-stream-error', listener: callback }),
        removeOnAskStreamError: (callback: Listener<'ask-response-stream-error'>) =>
            unlisten({ channel: 'ask-response-stream-error', listener: callback }),

        onShowTextInput: (callback: Listener<'ask:showTextInput'>) => listen({ channel: 'ask:showTextInput', listener: callback }),
        removeOnShowTextInput: (callback: Listener<'ask:showTextInput'>) => unlisten({ channel: 'ask:showTextInput', listener: callback }),
    },

    // src/renderer/listen/ListenView.js
    listenView: {
        // Window Management
        adjustWindowHeight,
        onForceHeightRecalc: (callback: Listener<'force-height-recalc'>) => listen({ channel: 'force-height-recalc', listener: callback }),

        // Analysis Preset Management
        listAnalysisPresets: () => invoke({ channel: 'listen:listAnalysisPresets', args: [] }),
        getAnalysisPreset: () => invoke({ channel: 'listen:getAnalysisPreset', args: [] }),
        setAnalysisPreset: (payload: InvokeArgs['listen:setAnalysisPreset'][0]) => invoke({ channel: 'listen:setAnalysisPreset', args: [payload] }),

        // Listeners
        onSessionStateChanged: (callback: Listener<'session-state-changed'>) => listen({ channel: 'session-state-changed', listener: callback }),
        removeOnSessionStateChanged: (callback: Listener<'session-state-changed'>) =>
            unlisten({ channel: 'session-state-changed', listener: callback }),
        onSyncConversationHistory: (callback: Listener<'listen:sync-conversation-history'>) =>
            listen({ channel: 'listen:sync-conversation-history', listener: callback }),
        removeOnSyncConversationHistory: (callback: Listener<'listen:sync-conversation-history'>) =>
            unlisten({ channel: 'listen:sync-conversation-history', listener: callback }),
        onPresetsUpdated: (callback: Listener<'presets-updated'>) => listen({ channel: 'presets-updated', listener: callback }),
        removeOnPresetsUpdated: (callback: Listener<'presets-updated'>) => unlisten({ channel: 'presets-updated', listener: callback }),
    },

    // src/renderer/listen/stt/SttView.js
    sttView: {
        // Listeners
        onSttUpdate: (callback: Listener<'stt-update'>) => listen({ channel: 'stt-update', listener: callback }),
        removeOnSttUpdate: (callback: Listener<'stt-update'>) => unlisten({ channel: 'stt-update', listener: callback }),

        // STT quota exceeded
        onSttQuotaExceeded: (callback: Listener<'stt:quotaExceeded'>) => listen({ channel: 'stt:quotaExceeded', listener: callback }),
        removeOnSttQuotaExceeded: (callback: Listener<'stt:quotaExceeded'>) => unlisten({ channel: 'stt:quotaExceeded', listener: callback }),
    },

    // src/renderer/listen/summary/SummaryView.js
    summaryView: {
        // Message Handling
        sendQuestionFromSummary: (text: string) => invoke({ channel: 'ask:sendQuestionFromSummary', args: [text] }),

        // Listeners
        onSummaryUpdate: (callback: Listener<'summary-update'>) => listen({ channel: 'summary-update', listener: callback }),
        removeOnSummaryUpdate: (callback: Listener<'summary-update'>) => unlisten({ channel: 'summary-update', listener: callback }),
        removeAllSummaryUpdateListeners: () => unlistenAll('summary-update'),
    },

    // The React windows' groups, one per feature, each call taking one object. The view-named groups
    // above go when their last Lit window is rewritten.

    // Every event from main: a React window listens only through `useIpcEvent`, which calls this.
    events: { on },

    // A session the app quit during (the recovery toast)
    recovery: {
        handleAction: ({ action, sessionId }: { action: RecoveryAction; sessionId: InvokeArgs['listen:handleRecoveryAction'][1] }) =>
            invoke({ channel: 'listen:handleRecoveryAction', args: [action, sessionId] }),
        // The header offers the toast for a session it was told about, placed under the header's bounds
        showToast: ({
            sessionInfo,
            headerBounds,
        }: {
            sessionInfo: InvokeArgs['recovery-toast:show'][0];
            headerBounds: InvokeArgs['recovery-toast:show'][1];
        }) => invoke({ channel: 'recovery-toast:show', args: [sessionInfo, headerBounds] }),
    },

    // The plan tooltip window: keep it while the pointer is over it, hide it when the pointer leaves.
    // The header's plan label shows it on hover and hides it (after a delay) on leave (`setVisible`).
    plan: {
        cancelHide: () => send({ channel: 'cancel-hide-plan-window', args: [] }),
        hide: () => send({ channel: 'hide-plan-window', args: [] }),
        setVisible: ({ visible }: { visible: boolean }) => send({ channel: 'window:showPlanWindow', args: [{ visible }] }),
    },

    // The settings window. Sign-in, the user and quitting are `common`; updates come as events. The
    // header's settings button shows it on hover (`show`) and hides it on leave (`hide`).
    settings: {
        show: () => send({ channel: 'show-settings-window', args: [] }),
        cancelHide: () => send({ channel: 'cancel-hide-settings-window', args: [] }),
        hide: () => send({ channel: 'hide-settings-window', args: [] }),
        getAppVersion: () => invoke({ channel: 'settings:get-app-version', args: [] }),
        checkForUpdates: () => invoke({ channel: 'app:check-for-updates', args: [] }),
        installUpdate: () => invoke({ channel: 'app:install-update', args: [] }),
        getContentProtectionStatus: () => invoke({ channel: 'get-content-protection-status', args: [] }),
        toggleContentProtection: () => invoke({ channel: 'toggle-content-protection', args: [] }),
        getCurrentShortcuts: () => invoke({ channel: 'settings:getCurrentShortcuts', args: [] }),
        getDisplays: () => invoke({ channel: 'get-displays', args: [] }),
        moveToDisplay: ({ displayId }: { displayId: number }) => invoke({ channel: 'move-to-display', args: [displayId] }),
        moveWindowStep: ({ direction }: { direction: InvokeArgs['move-window-step'][0] }) =>
            invoke({ channel: 'move-window-step', args: [direction] }),
        openPersonalizePage: () => invoke({ channel: 'open-personalize-page', args: [] }),
        openDbPath: () => invoke({ channel: 'settings:open-db-path', args: [] }),
        showPermissionOnboarding: () => invoke({ channel: 'header:force-show-permission', args: [] }),
        signOut: () => invoke({ channel: 'sign-out', args: [] }),
    },

    // The screenshot preview window: keep it while the pointer is over it, hide it when the pointer leaves
    screenshot: {
        cancelHide: () => send({ channel: 'cancel-hide-screenshot-window', args: [] }),
        hide: () => send({ channel: 'hide-screenshot-window', args: [] }),
    },

    // Audio capture (src/renderer/audio): the audio it sends main, and the macOS system-audio helper.
    // Main's `system-audio-data` and `change-listen-capture-state` arrive through `events.on`.
    audio: {
        sendMicAudio: ({ data, mimeType }: InvokeArgs['listen:sendMicAudio'][0]) =>
            invoke({ channel: 'listen:sendMicAudio', args: [{ data, mimeType }] }),
        sendSystemAudio: ({ data, mimeType }: InvokeArgs['listen:sendSystemAudio'][0]) =>
            invoke({ channel: 'listen:sendSystemAudio', args: [{ data, mimeType }] }),
        startMacosSystemAudio: () => invoke({ channel: 'listen:startMacosSystemAudio', args: [] }),
        stopMacosSystemAudio: () => invoke({ channel: 'listen:stopMacosSystemAudio', args: [] }),
        isSessionActive: () => invoke({ channel: 'listen:isSessionActive', args: [] }),
    },

    // The header window: where it is, a drag, the size of each of its states, and which state it shows
    header: {
        getPosition: () => invoke({ channel: 'get-header-position', args: [] }),
        moveTo: ({ x, y }: { x: number; y: number }) => invoke({ channel: 'move-header-to', args: [x, y] }),
        resize: ({ width, height }: InvokeArgs['resize-header-window'][0]) => invoke({ channel: 'resize-header-window', args: [{ width, height }] }),
        notifyState: ({ state }: { state: SendArgs['header-state-changed'][0] }) => send({ channel: 'header-state-changed', args: [state] }),
    },

    // Sign-in started in this window, so every window shows it (main answers with the `auth-started` event)
    auth: {
        notifyStarted: () => send({ channel: 'auth-started', args: [] }),
    },

    // macOS's microphone and screen-recording permissions (the header's permission setup)
    permissions: {
        check: () => invoke({ channel: 'check-system-permissions', args: [] }),
        requestMicrophone: () => invoke({ channel: 'request-microphone-permission', args: [] }),
        openSystemPreferences: ({ pane }: { pane: InvokeArgs['open-system-preferences'][0] }) =>
            invoke({ channel: 'open-system-preferences', args: [pane] }),
    },

    // The model state, read again once the permissions are granted
    model: {
        reInitializeState: () => invoke({ channel: 'model:re-initialize-state', args: [] }),
    },

    // The listen session from the header: the Listen button, the listen window, and a session the app quit during
    listen: {
        changeSession: ({ buttonText }: { buttonText: ListenButtonText }) => invoke({ channel: 'listen:changeSession', args: [buttonText] }),
        isWindowVisible: () => invoke({ channel: 'window:is-visible', args: ['listen'] }),
        setWindowVisibility: ({ visible }: { visible: boolean }) => invoke({ channel: 'window:set-visibility', args: [{ name: 'listen', visible }] }),
        getStrandedSession: () => invoke({ channel: 'listen:getStrandedSession', args: [] }),
    },

    // Ask from the header: the Ask button opens or closes the Ask window
    ask: {
        toggle: () => invoke({ channel: 'ask:toggleAskButton', args: [] }),
    },

    // The Show / Hide shortcut's action, from the header
    shortcuts: {
        toggleAllWindowsVisibility: () => invoke({ channel: 'shortcut:toggleAllWindowsVisibility', args: [] }),
    },
};

// The shape of `window.api`: the React windows read it through ./windowApi.d.ts.
export type WhisperApi = typeof api;

contextBridge.exposeInMainWorld('api', api);
