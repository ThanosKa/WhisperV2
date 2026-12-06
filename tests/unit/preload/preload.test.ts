import { beforeAll, describe, expect, test, vi } from "vitest";
import { electronMock } from "@/tests/setup/electron-mocks";

let api: Record<string, Record<string, unknown>>;

beforeAll(async () => {
  process.argv.push("--whisper-api-base-url=https://www.app-whisper.com");
  await import("@/preload/preload");
  const [name, exposed] =
    electronMock.contextBridge.exposeInMainWorld.mock.calls[0] ?? [];
  expect(name).toBe("api");
  api = exposed;
});

const method = ({ namespace, name }: { namespace: string; name: string }) => {
  const fn = api[namespace]?.[name];
  if (typeof fn !== "function")
    throw new Error(`window.api.${namespace}.${name} is not a function`);
  return (...args: unknown[]): unknown => Reflect.apply(fn, undefined, args);
};

const expectedShape = {
  platform: ["isLinux", "isMacOS"],
  env: ["API_BASE_URL"],
  app: ["quitApplication", "openExternal"],
  events: ["on"],
  recovery: ["handleAction", "showToast"],
  plan: ["cancelHide", "hide", "setVisible"],
  settings: [
    "show",
    "hide",
    "getAppVersion",
    "checkForUpdates",
    "installUpdate",
    "getContentProtectionStatus",
    "toggleContentProtection",
    "getDisplays",
    "moveToDisplay",
    "moveWindowStep",
    "openPersonalizePage",
    "openDataFolder",
    "showPermissionOnboarding",
    "signOut",
  ],
  screenshot: ["cancelHide", "hide", "show"],
  audio: [
    "sendMicAudio",
    "sendSystemAudio",
    "startMacosSystemAudio",
    "stopMacosSystemAudio",
    "isSessionActive",
  ],
  header: ["getPosition", "moveTo", "resize", "notifyState"],
  auth: ["getCurrentUser", "startWebappAuth", "notifyStarted"],
  permissions: ["check", "requestMicrophone", "openSystemPreferences"],
  listen: [
    "changeSession",
    "isWindowVisible",
    "setWindowVisibility",
    "getStrandedSession",
    "adjustWindowHeight",
    "listAnalysisPresets",
    "getAnalysisPreset",
    "setAnalysisPreset",
    "sendQuestionFromSummary",
  ],
  ask: [
    "toggle",
    "close",
    "adjustWindowHeight",
    "sendQuestion",
    "setUseScreenCapture",
    "interruptStream",
  ],
  shortcuts: ["toggleAllWindowsVisibility"],
};

describe("window.api", () => {
  test("has the namespaces and methods the windows use", () => {
    const shape = Object.fromEntries(
      Object.entries(api).map(([namespace, members]) => [
        namespace,
        Object.keys(members),
      ]),
    );
    expect(shape).toEqual(expectedShape);
  });

  test("carries platform and the API base URL main passed in", () => {
    expect(api.platform).toEqual({
      isLinux: process.platform === "linux",
      isMacOS: process.platform === "darwin",
    });
    expect(api.env).toEqual({ API_BASE_URL: "https://www.app-whisper.com" });
  });

  test.each<[string, string, unknown[], string, unknown[]]>([
    [
      "ask",
      "sendQuestion",
      [{ text: "Search it", useScreenCapture: false, webSearchEnabled: true }],
      "ask:send-question",
      ["Search it", false, true],
    ],
    [
      "ask",
      "adjustWindowHeight",
      [{ height: 420 }],
      "adjust-window-height",
      [{ winName: "ask", height: 420 }],
    ],
    ["ask", "close", [], "ask:close", []],
    [
      "ask",
      "setUseScreenCapture",
      [{ useScreenCapture: false }],
      "ask:set-use-screen-capture",
      [false],
    ],
    ["ask", "interruptStream", [], "ask:interrupt-stream", []],
    [
      "listen",
      "adjustWindowHeight",
      [{ height: 300 }],
      "adjust-window-height",
      [{ winName: "listen", height: 300 }],
    ],
    ["listen", "listAnalysisPresets", [], "listen:list-analysis-presets", []],
    ["listen", "getAnalysisPreset", [], "listen:get-analysis-preset", []],
    [
      "listen",
      "sendQuestionFromSummary",
      [{ text: "Define X" }],
      "listen:send-question-from-summary",
      ["Define X"],
    ],
    ["header", "getPosition", [], "header:get-position", []],
    ["header", "moveTo", [{ x: 412, y: 8 }], "header:move-to", [412, 8]],
    [
      "header",
      "resize",
      [{ width: 600, height: 50 }],
      "header:resize",
      [{ width: 600, height: 50 }],
    ],
    [
      "listen",
      "changeSession",
      [{ buttonText: "Stop" }],
      "listen:change-session",
      ["Stop"],
    ],
    [
      "listen",
      "setWindowVisibility",
      [{ visible: false }],
      "listen:set-window-visibility",
      [{ name: "listen", visible: false }],
    ],
    ["listen", "isWindowVisible", [], "listen:is-window-visible", ["listen"]],
    ["listen", "getStrandedSession", [], "listen:get-stranded-session", []],
    ["ask", "toggle", [], "ask:toggle", []],
    [
      "shortcuts",
      "toggleAllWindowsVisibility",
      [],
      "shortcuts:toggle-all-windows-visibility",
      [],
    ],
    ["permissions", "check", [], "permissions:check", []],
    [
      "permissions",
      "requestMicrophone",
      [],
      "permissions:request-microphone",
      [],
    ],
    [
      "permissions",
      "openSystemPreferences",
      [{ pane: "screen-recording" }],
      "permissions:open-system-preferences",
      ["screen-recording"],
    ],
    [
      "recovery",
      "handleAction",
      [{ action: "resume", sessionId: "session-1" }],
      "recovery:handle-action",
      ["resume", "session-1"],
    ],
    [
      "recovery",
      "showToast",
      [
        {
          sessionInfo: { id: "session-1", title: "Standup", started_at: null },
          headerBounds: { x: 1, y: 2, width: 600, height: 50 },
        },
      ],
      "recovery:show-toast",
      [
        { id: "session-1", title: "Standup", started_at: null },
        { x: 1, y: 2, width: 600, height: 50 },
      ],
    ],
    [
      "listen",
      "setAnalysisPreset",
      [{ presetId: "meetings" }],
      "listen:set-analysis-preset",
      [{ presetId: "meetings" }],
    ],
    [
      "settings",
      "moveWindowStep",
      [{ direction: "left" }],
      "settings:move-window-step",
      ["left"],
    ],
    [
      "settings",
      "moveToDisplay",
      [{ displayId: 2 }],
      "settings:move-to-display",
      [2],
    ],
    [
      "app",
      "openExternal",
      ["https://example.com"],
      "app:open-external",
      ["https://example.com"],
    ],
    [
      "audio",
      "sendMicAudio",
      [{ data: "AAAA", mimeType: "audio/pcm;rate=16000" }],
      "audio:send-mic-audio",
      [{ data: "AAAA", mimeType: "audio/pcm;rate=16000" }],
    ],
    [
      "audio",
      "sendSystemAudio",
      [{ data: "AAAA", mimeType: "audio/pcm;rate=16000" }],
      "audio:send-system-audio",
      [{ data: "AAAA", mimeType: "audio/pcm;rate=16000" }],
    ],
    [
      "audio",
      "startMacosSystemAudio",
      [],
      "audio:start-macos-system-audio",
      [],
    ],
    ["audio", "stopMacosSystemAudio", [], "audio:stop-macos-system-audio", []],
    ["audio", "isSessionActive", [], "audio:is-session-active", []],
  ])(
    "%s.%s invokes its channel with the same arguments as before",
    (namespace, name, args, channel, sent) => {
      electronMock.ipcRenderer.invoke.mockReturnValue(
        Promise.resolve("answer"),
      );

      expect(method({ namespace, name })(...args)).toBeInstanceOf(Promise);
      expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith(
        channel,
        ...sent,
      );
    },
  );

  test("an invoke resolves with what main answered", async () => {
    electronMock.ipcRenderer.invoke.mockReturnValue(Promise.resolve("1.7.0"));

    await expect(
      method({ namespace: "settings", name: "getAppVersion" })(),
    ).resolves.toBe("1.7.0");
  });

  test.each<[string, string, unknown[], string, unknown[]]>([
    [
      "plan",
      "setVisible",
      [{ visible: true }],
      "plan:set-visible",
      [{ visible: true }],
    ],
    [
      "plan",
      "setVisible",
      [{ visible: false }],
      "plan:set-visible",
      [{ visible: false }],
    ],
    [
      "screenshot",
      "show",
      [{ base64Data: "iVBOR", position: { x: 1, y: 2 } }],
      "screenshot:show",
      [{ base64Data: "iVBOR", position: { x: 1, y: 2 } }],
    ],
    [
      "header",
      "notifyState",
      [{ state: "main" }],
      "header:notify-state",
      ["main"],
    ],
    ["auth", "notifyStarted", [], "auth:notify-started", []],
    ["settings", "show", [], "settings:show", []],
    ["plan", "cancelHide", [], "plan:cancel-hide", []],
    ["plan", "hide", [], "plan:hide", []],
    ["settings", "hide", [], "settings:hide", []],
    ["screenshot", "cancelHide", [], "screenshot:cancel-hide", []],
    ["screenshot", "hide", [], "screenshot:hide", []],
  ])(
    "%s.%s sends its channel with the same arguments as before",
    (namespace, name, args, channel, sent) => {
      method({ namespace, name })(...args);

      expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith(
        channel,
        ...sent,
      );
    },
  );

  describe("events.on", () => {
    const registeredListener = (channel: string) => {
      const registered: unknown = electronMock.ipcRenderer.on.mock.calls.find(
        ([name]) => name === channel,
      )?.[1];
      if (typeof registered !== "function")
        throw new Error(`no ${channel} listener`);
      return registered;
    };

    test("passes main's payload to the listener, without the IPC event", () => {
      const listener = vi.fn();
      method({ namespace: "events", name: "on" })({
        channel: "recovery:show-toast",
        listener,
      });

      Reflect.apply(registeredListener("recovery:show-toast"), undefined, [
        { sender: {} },
        { id: "session-1", title: "Standup", started_at: null },
      ]);

      expect(listener).toHaveBeenCalledWith({
        id: "session-1",
        title: "Standup",
        started_at: null,
      });
    });

    test("returns the function that removes that listener, and no other", () => {
      const unsubscribe = method({ namespace: "events", name: "on" })({
        channel: "auth:notify-started",
        listener: vi.fn(),
      });
      if (typeof unsubscribe !== "function")
        throw new Error("events.on returned no unsubscribe function");
      const registered = registeredListener("auth:notify-started");

      Reflect.apply(unsubscribe, undefined, []);

      expect(electronMock.ipcRenderer.removeListener.mock.calls).toEqual([
        ["auth:notify-started", registered],
      ]);
      expect(
        electronMock.ipcRenderer.removeAllListeners,
      ).not.toHaveBeenCalled();
    });
  });
});
