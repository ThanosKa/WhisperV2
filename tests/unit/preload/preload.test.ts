import { beforeAll, describe, expect, test, vi } from 'vitest';
import { electronMock } from '../../setup/electronMocks';

// The preload's `window.api`, as the Lit windows get it through contextBridge.
let api: Record<string, Record<string, unknown>>;

beforeAll(async () => {
    process.argv.push('--whisper-api-base-url=https://www.app-whisper.com');
    await import('../../../src/preload/preload');
    const [name, exposed] = electronMock.contextBridge.exposeInMainWorld.mock.calls[0] ?? [];
    expect(name).toBe('api');
    api = exposed;
});

const method = ({ namespace, name }: { namespace: string; name: string }) => {
    const fn = api[namespace]?.[name];
    if (typeof fn !== 'function') throw new Error(`window.api.${namespace}.${name} is not a function`);
    return (...args: unknown[]): unknown => fn(...args);
};

// Today's `window.api`, without the methods whose channel had no handler or no sender.
const expectedShape = {
    platform: ['isLinux', 'isMacOS', 'isWindows', 'platform'],
    env: ['API_BASE_URL'],
    common: ['getCurrentUser', 'startWebappAuth', 'resetAuthState', 'quitApplication', 'openExternal'],
    quota: ['onUpdate', 'removeOnUpdate', 'removeAll'],
    whisperApp: ['onClickThroughToggled', 'removeOnClickThroughToggled', 'removeAllClickThroughListeners'],
    askView: [
        'closeAskWindow',
        'adjustWindowHeight',
        'sendMessage',
        'setUseScreenCapture',
        'interruptStream',
        'showScreenshotWindow',
        'hideScreenshotWindow',
        'onAskStateUpdate',
        'removeOnAskStateUpdate',
        'onAskStreamError',
        'removeOnAskStreamError',
        'onShowTextInput',
        'removeOnShowTextInput',
    ],
    listenView: [
        'adjustWindowHeight',
        'onForceHeightRecalc',
        'listAnalysisPresets',
        'getAnalysisPreset',
        'setAnalysisPreset',
        'onSessionStateChanged',
        'removeOnSessionStateChanged',
        'onSyncConversationHistory',
        'removeOnSyncConversationHistory',
        'onPresetsUpdated',
        'removeOnPresetsUpdated',
    ],
    sttView: ['onSttUpdate', 'removeOnSttUpdate', 'onSttQuotaExceeded', 'removeOnSttQuotaExceeded'],
    summaryView: ['sendQuestionFromSummary', 'onSummaryUpdate', 'removeOnSummaryUpdate', 'removeAllSummaryUpdateListeners'],
    // The React windows' groups, named by feature
    events: ['on'],
    recovery: ['handleAction', 'showToast'],
    plan: ['cancelHide', 'hide', 'setVisible'],
    settings: [
        'show',
        'cancelHide',
        'hide',
        'getAppVersion',
        'checkForUpdates',
        'installUpdate',
        'getContentProtectionStatus',
        'toggleContentProtection',
        'getCurrentShortcuts',
        'getDisplays',
        'moveToDisplay',
        'moveWindowStep',
        'openPersonalizePage',
        'openDbPath',
        'showPermissionOnboarding',
        'signOut',
    ],
    screenshot: ['cancelHide', 'hide'],
    audio: ['sendMicAudio', 'sendSystemAudio', 'startMacosSystemAudio', 'stopMacosSystemAudio', 'isSessionActive'],
    header: ['getPosition', 'moveTo', 'resize', 'notifyState'],
    auth: ['notifyStarted'],
    permissions: ['check', 'requestMicrophone', 'openSystemPreferences'],
    model: ['reInitializeState'],
    listen: ['changeSession', 'isWindowVisible', 'setWindowVisibility', 'getStrandedSession'],
    ask: ['toggle'],
    shortcuts: ['toggleAllWindowsVisibility'],
};

describe('window.api', () => {
    test('has the namespaces and methods of the Lit windows, and the feature groups of the React windows', () => {
        const shape = Object.fromEntries(Object.entries(api).map(([namespace, members]) => [namespace, Object.keys(members)]));
        expect(shape).toEqual(expectedShape);
    });

    test('carries platform and the API base URL main passed in', () => {
        expect(api.platform).toMatchObject({
            platform: process.platform,
            isMacOS: process.platform === 'darwin',
        });
        expect(api.env).toEqual({ API_BASE_URL: 'https://www.app-whisper.com' });
    });

    test.each<[string, string, unknown[], string, unknown[]]>([
        ['askView', 'sendMessage', ['What did they decide?'], 'ask:sendQuestionFromAsk', ['What did they decide?', true, false]],
        ['askView', 'sendMessage', ['Search it', false, true], 'ask:sendQuestionFromAsk', ['Search it', false, true]],
        ['askView', 'adjustWindowHeight', ['ask', 420], 'adjust-window-height', [{ winName: 'ask', height: 420 }]],
        ['listenView', 'adjustWindowHeight', ['listen', 300], 'adjust-window-height', [{ winName: 'listen', height: 300 }]],
        ['header', 'getPosition', [], 'get-header-position', []],
        ['header', 'moveTo', [{ x: 412, y: 8 }], 'move-header-to', [412, 8]],
        ['header', 'resize', [{ width: 600, height: 50 }], 'resize-header-window', [{ width: 600, height: 50 }]],
        ['listen', 'changeSession', [{ buttonText: 'Stop' }], 'listen:changeSession', ['Stop']],
        ['listen', 'setWindowVisibility', [{ visible: false }], 'window:set-visibility', [{ name: 'listen', visible: false }]],
        ['listen', 'isWindowVisible', [], 'window:is-visible', ['listen']],
        ['listen', 'getStrandedSession', [], 'listen:getStrandedSession', []],
        ['ask', 'toggle', [], 'ask:toggleAskButton', []],
        ['shortcuts', 'toggleAllWindowsVisibility', [], 'shortcut:toggleAllWindowsVisibility', []],
        ['permissions', 'check', [], 'check-system-permissions', []],
        ['permissions', 'requestMicrophone', [], 'request-microphone-permission', []],
        ['permissions', 'openSystemPreferences', [{ pane: 'screen-recording' }], 'open-system-preferences', ['screen-recording']],
        ['model', 'reInitializeState', [], 'model:re-initialize-state', []],
        ['recovery', 'handleAction', [{ action: 'resume', sessionId: 'session-1' }], 'listen:handleRecoveryAction', ['resume', 'session-1']],
        [
            'recovery',
            'showToast',
            [{ sessionInfo: { id: 'session-1', title: 'Standup', started_at: null }, headerBounds: { x: 1, y: 2, width: 600, height: 50 } }],
            'recovery-toast:show',
            [
                { id: 'session-1', title: 'Standup', started_at: null },
                { x: 1, y: 2, width: 600, height: 50 },
            ],
        ],
        ['listenView', 'setAnalysisPreset', [{ presetId: 'meetings' }], 'listen:setAnalysisPreset', [{ presetId: 'meetings' }]],
        ['settings', 'moveWindowStep', [{ direction: 'left' }], 'move-window-step', ['left']],
        ['settings', 'moveToDisplay', [{ displayId: 2 }], 'move-to-display', [2]],
        ['common', 'openExternal', ['https://example.com'], 'open-external', ['https://example.com']],
        [
            'audio',
            'sendMicAudio',
            [{ data: 'AAAA', mimeType: 'audio/pcm;rate=16000' }],
            'listen:sendMicAudio',
            [{ data: 'AAAA', mimeType: 'audio/pcm;rate=16000' }],
        ],
        [
            'audio',
            'sendSystemAudio',
            [{ data: 'AAAA', mimeType: 'audio/pcm;rate=16000' }],
            'listen:sendSystemAudio',
            [{ data: 'AAAA', mimeType: 'audio/pcm;rate=16000' }],
        ],
        ['audio', 'startMacosSystemAudio', [], 'listen:startMacosSystemAudio', []],
        ['audio', 'stopMacosSystemAudio', [], 'listen:stopMacosSystemAudio', []],
        ['audio', 'isSessionActive', [], 'listen:isSessionActive', []],
    ])('%s.%s invokes its channel with the same arguments as before', (namespace, name, args, channel, sent) => {
        electronMock.ipcRenderer.invoke.mockReturnValue(Promise.resolve('answer'));

        expect(method({ namespace, name })(...args)).toBeInstanceOf(Promise);
        expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith(channel, ...sent);
    });

    test('an invoke resolves with what main answered', async () => {
        electronMock.ipcRenderer.invoke.mockReturnValue(Promise.resolve('1.7.0'));

        await expect(method({ namespace: 'settings', name: 'getAppVersion' })()).resolves.toBe('1.7.0');
    });

    test.each<[string, string, unknown[], string, unknown[]]>([
        ['plan', 'setVisible', [{ visible: true }], 'window:showPlanWindow', [{ visible: true }]],
        ['plan', 'setVisible', [{ visible: false }], 'window:showPlanWindow', [{ visible: false }]],
        ['askView', 'showScreenshotWindow', ['iVBOR', { x: 1, y: 2 }], 'show-screenshot-window', [{ base64Data: 'iVBOR', position: { x: 1, y: 2 } }]],
        ['header', 'notifyState', [{ state: 'main' }], 'header-state-changed', ['main']],
        ['auth', 'notifyStarted', [], 'auth-started', []],
        ['settings', 'show', [], 'show-settings-window', []],
        ['plan', 'cancelHide', [], 'cancel-hide-plan-window', []],
        ['plan', 'hide', [], 'hide-plan-window', []],
        ['settings', 'cancelHide', [], 'cancel-hide-settings-window', []],
        ['settings', 'hide', [], 'hide-settings-window', []],
        ['screenshot', 'cancelHide', [], 'cancel-hide-screenshot-window', []],
        ['screenshot', 'hide', [], 'hide-screenshot-window', []],
    ])('%s.%s sends its channel with the same arguments as before', (namespace, name, args, channel, sent) => {
        method({ namespace, name })(...args);

        expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith(channel, ...sent);
    });

    test('a listener is added and removed with the same function the window passed', () => {
        const listener = vi.fn();
        method({ namespace: 'listenView', name: 'onSessionStateChanged' })(listener);
        method({ namespace: 'listenView', name: 'removeOnSessionStateChanged' })(listener);

        expect(electronMock.ipcRenderer.on).toHaveBeenCalledWith('session-state-changed', listener);
        expect(electronMock.ipcRenderer.removeListener).toHaveBeenCalledWith('session-state-changed', listener);
    });

    describe('events.on', () => {
        const registeredListener = (channel: string) => {
            const registered: unknown = electronMock.ipcRenderer.on.mock.calls.find(([name]) => name === channel)?.[1];
            if (typeof registered !== 'function') throw new Error(`no ${channel} listener`);
            return registered;
        };

        test("passes main's payload to the listener, without the IPC event", () => {
            const listener = vi.fn();
            method({ namespace: 'events', name: 'on' })({ channel: 'recovery-toast:show', listener });

            registeredListener('recovery-toast:show')({ sender: {} }, { id: 'session-1', title: 'Standup', started_at: null });

            expect(listener).toHaveBeenCalledWith({
                id: 'session-1',
                title: 'Standup',
                started_at: null,
            });
        });

        test('returns the function that removes that listener, and no other', () => {
            const unsubscribe = method({ namespace: 'events', name: 'on' })({
                channel: 'recovery-toast:hide',
                listener: vi.fn(),
            });
            if (typeof unsubscribe !== 'function') throw new Error('events.on returned no unsubscribe function');
            const registered = registeredListener('recovery-toast:hide');

            unsubscribe();

            expect(electronMock.ipcRenderer.removeListener.mock.calls).toEqual([['recovery-toast:hide', registered]]);
            expect(electronMock.ipcRenderer.removeAllListeners).not.toHaveBeenCalled();
        });
    });
});
