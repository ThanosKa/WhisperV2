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
  recovery: ["handleAction", "hideToast", "showToast"],
  plan: ["cancelHide", "hide", "setVisible"],
  settings: [
    "adjustWindowHeight",
    "show",
    "hide",
    "getAppVersion",
    "checkForUpdates",
    "installUpdate",
    "getContentProtectionStatus",
    "toggleContentProtection",
    "getDisplays",
    "getErrorReports",
    "getTransparency",
    "moveToDisplay",
    "moveWindowStep",
    "openPersonalizePage",
    "openDataFolder",
    "showPermissionOnboarding",
    "signOut",
    "getAi",
    "getCredits",
    "setAi",
    "setErrorReports",
    "setTransparency",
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
    "listChats",
    "openChat",
    "renameChat",
    "deleteChat",
    "adjustWindowHeight",
    "sendQuestion",
    "askAgain",
    "setUseScreenCapture",
    "interruptStream",
    "newChat",
    "useModel",
  ],
  shortcuts: ["toggleAllWindowsVisibility"],
};

describe("window.api", () => {
  test("has the namespaces and methods the windows use", () => {
    const sorted = (shape: Record<string, string[]>) =>
      Object.fromEntries(
        Object.entries(shape)
          .map(([namespace, members]): [string, string[]] => [
            namespace,
            [...members].sort(),
          ])
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      );
    expect(
      sorted(
        Object.fromEntries(
          Object.entries(api).map(([namespace, members]) => [
            namespace,
            Object.keys(members),
          ]),
        ),
      ),
    ).toEqual(sorted(expectedShape));
  });

  test("carries platform and the API base URL main passed in", () => {
    expect(api.platform).toEqual({
      isLinux: process.platform === "linux",
      isMacOS: process.platform === "darwin",
    });
    expect(api.env).toEqual({ API_BASE_URL: "https://www.app-whisper.com" });
  });

  test.each<[string, string, unknown[], string]>([
    [
      "ask",
      "sendQuestion",
      [{ text: "Search it", useScreenCapture: false, webSearchEnabled: true }],
      "ask:send-question",
    ],
    [
      "ask",
      "adjustWindowHeight",
      [{ height: 420 }],
      "ask:adjust-window-height",
    ],
    ["ask", "close", [], "ask:close"],
    [
      "ask",
      "setUseScreenCapture",
      [{ useScreenCapture: false }],
      "ask:set-use-screen-capture",
    ],
    ["ask", "interruptStream", [], "ask:interrupt-stream"],
    [
      "ask",
      "askAgain",
      [{ turnId: 3, text: "What did they promise?" }],
      "ask:ask-again",
    ],
    ["ask", "listChats", [{ query: "key" }], "ask:list-chats"],
    ["ask", "openChat", [{ chatId: "chat-1" }], "ask:open-chat"],
    [
      "ask",
      "renameChat",
      [{ chatId: "chat-1", title: "The spare key" }],
      "ask:rename-chat",
    ],
    ["ask", "deleteChat", [{ chatId: "chat-1" }], "ask:delete-chat"],
    [
      "listen",
      "adjustWindowHeight",
      [{ height: 300 }],
      "listen:adjust-window-height",
    ],
    ["listen", "listAnalysisPresets", [], "listen:list-analysis-presets"],
    ["listen", "getAnalysisPreset", [], "listen:get-analysis-preset"],
    [
      "listen",
      "sendQuestionFromSummary",
      [{ text: "Define X" }],
      "listen:send-question-from-summary",
    ],
    ["header", "getPosition", [], "header:get-position"],
    ["header", "moveTo", [{ x: 412, y: 8 }], "header:move-to"],
    ["header", "resize", [{ width: 600, height: 50 }], "header:resize"],
    ["listen", "changeSession", [{ action: "pause" }], "listen:change-session"],
    [
      "listen",
      "setWindowVisibility",
      [{ visible: false }],
      "listen:set-window-visibility",
    ],
    ["listen", "isWindowVisible", [], "listen:is-window-visible"],
    ["listen", "getStrandedSession", [], "listen:get-stranded-session"],
    ["ask", "toggle", [], "ask:toggle"],
    [
      "shortcuts",
      "toggleAllWindowsVisibility",
      [],
      "shortcuts:toggle-all-windows-visibility",
    ],
    ["permissions", "check", [], "permissions:check"],
    ["permissions", "requestMicrophone", [], "permissions:request-microphone"],
    [
      "permissions",
      "openSystemPreferences",
      [{ pane: "screen-recording" }],
      "permissions:open-system-preferences",
    ],
    [
      "recovery",
      "handleAction",
      [{ action: "resume", sessionId: "session-1" }],
      "recovery:handle-action",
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
    ],
    [
      "listen",
      "setAnalysisPreset",
      [{ presetId: "meetings" }],
      "listen:set-analysis-preset",
    ],
    [
      "settings",
      "moveWindowStep",
      [{ direction: "left" }],
      "settings:move-window-step",
    ],
    [
      "settings",
      "moveToDisplay",
      [{ displayId: 2 }],
      "settings:move-to-display",
    ],
    ["app", "openExternal", ["https://example.com"], "app:open-external"],
    [
      "audio",
      "sendMicAudio",
      [{ data: "AAAA", mimeType: "audio/pcm;rate=16000" }],
      "audio:send-mic-audio",
    ],
    [
      "audio",
      "sendSystemAudio",
      [{ data: "AAAA", mimeType: "audio/pcm;rate=16000" }],
      "audio:send-system-audio",
    ],
    ["audio", "startMacosSystemAudio", [], "audio:start-macos-system-audio"],
    ["audio", "stopMacosSystemAudio", [], "audio:stop-macos-system-audio"],
    ["audio", "isSessionActive", [], "audio:is-session-active"],
  ])(
    "%s.%s invokes its channel with its argument as the payload",
    (namespace, name, args, channel) => {
      electronMock.ipcRenderer.invoke.mockReturnValue(
        Promise.resolve("answer"),
      );

      expect(method({ namespace, name })(...args)).toBeInstanceOf(Promise);
      expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith(
        channel,
        ...args,
      );
    },
  );

  test("an invoke resolves with what main answered", async () => {
    electronMock.ipcRenderer.invoke.mockReturnValue(Promise.resolve("1.7.0"));

    await expect(
      method({ namespace: "settings", name: "getAppVersion" })(),
    ).resolves.toBe("1.7.0");
  });

  test.each<[string, string, unknown[], string]>([
    ["plan", "setVisible", [{ visible: true }], "plan:set-visible"],
    ["plan", "setVisible", [{ visible: false }], "plan:set-visible"],
    [
      "screenshot",
      "show",
      [{ base64Data: "iVBOR", position: { x: 1, y: 2 } }],
      "screenshot:show",
    ],
    ["header", "notifyState", [{ state: "main" }], "header:notify-state"],
    ["auth", "notifyStarted", [], "auth:notify-started"],
    ["settings", "show", [], "settings:show"],
    ["plan", "cancelHide", [], "plan:cancel-hide"],
    ["plan", "hide", [], "plan:hide"],
    ["settings", "hide", [], "settings:hide"],
    ["screenshot", "cancelHide", [], "screenshot:cancel-hide"],
    ["screenshot", "hide", [], "screenshot:hide"],
  ])(
    "%s.%s sends its channel with its argument as the payload",
    (namespace, name, args, channel) => {
      method({ namespace, name })(...args);

      expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith(
        channel,
        ...args,
      );
    },
  );

  test("a method used as a click handler sends no payload, not the click event", () => {
    const click = { type: "click", target: {} };

    method({ namespace: "settings", name: "hide" })(click);
    method({ namespace: "auth", name: "getCurrentUser" })(click);

    expect(electronMock.ipcRenderer.send.mock.calls).toEqual([
      ["settings:hide"],
    ]);
    expect(electronMock.ipcRenderer.invoke.mock.calls).toEqual([
      ["auth:get-current-user"],
    ]);
  });

  test("a method forwards its payload and drops any extra argument", () => {
    method({ namespace: "header", name: "moveTo" })({ x: 412, y: 8 }, "extra");
    method({ namespace: "plan", name: "setVisible" })(
      { visible: true },
      { type: "mouseenter" },
    );

    expect(electronMock.ipcRenderer.invoke.mock.calls).toEqual([
      ["header:move-to", { x: 412, y: 8 }],
    ]);
    expect(electronMock.ipcRenderer.send.mock.calls).toEqual([
      ["plan:set-visible", { visible: true }],
    ]);
  });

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

    test("refuses a channel main never sends on", () => {
      expect(() =>
        method({ namespace: "events", name: "on" })({
          channel: "settings:sign-out",
          listener: vi.fn(),
        }),
      ).toThrow(/settings:sign-out is not an event channel/);
      expect(electronMock.ipcRenderer.on).not.toHaveBeenCalled();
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
