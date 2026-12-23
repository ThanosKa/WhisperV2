import { describe, expect, test } from "vitest";
import { ipcChannels } from "@/shared/ipc-channels";

const invokeCallsFromTheUi: [string, unknown][] = [
  ["settings:get-app-version", undefined],
  ["settings:open-data-folder", undefined],
  ["settings:get-ai", undefined],
  ["settings:get-credits", undefined],
  ["settings:get-error-reports", undefined],
  ["settings:set-error-reports", { enabled: false }],
  ["settings:get-transparency", undefined],
  ["settings:set-transparency", { transparency: 70 }],
  [
    "settings:set-ai",
    {
      ask: { model: "claude-opus-5-6", effort: "medium" },
      listen: { model: "claude-haiku-5-5", effort: "low" },
    },
  ],
  ["shortcuts:toggle-all-windows-visibility", undefined],
  ["permissions:check", undefined],
  ["permissions:request-microphone", undefined],
  ["permissions:open-system-preferences", { pane: "screen-recording" }],
  ["auth:get-current-user", undefined],
  ["auth:start-webapp-auth", undefined],
  ["settings:sign-out", undefined],
  ["app:quit-application", undefined],
  ["settings:check-for-updates", undefined],
  ["settings:install-update", undefined],
  [
    "ask:send-question",
    {
      text: "What did they decide?",
      useScreenCapture: true,
    },
  ],
  ["ask:ask-again", { turnId: 3, text: "What did they promise?" }],
  ["listen:send-question-from-summary", { text: "Who owns the launch?" }],
  ["ask:toggle", undefined],
  ["ask:set-use-screen-capture", { useScreenCapture: true }],
  ["ask:close", undefined],
  ["ask:interrupt-stream", undefined],
  ["ask:new-chat", undefined],
  ["ask:use-model", { model: "claude-sonnet-5-6" }],
  ["ask:list-chats", { query: "" }],
  ["ask:open-chat", { chatId: "chat-1" }],
  ["ask:rename-chat", { chatId: "chat-1", title: "The spare key" }],
  ["ask:delete-chat", { chatId: "chat-1" }],
  ["audio:send-mic-audio", { data: "AAAA", mimeType: "audio/pcm;rate=16000" }],
  [
    "audio:send-system-audio",
    { data: "BBBB", mimeType: "audio/pcm;rate=16000" },
  ],
  ["audio:start-macos-system-audio", undefined],
  ["audio:stop-macos-system-audio", undefined],
  ["audio:is-session-active", undefined],
  ["listen:change-session", { action: "start" }],
  ["listen:change-session", { action: "pause" }],
  ["listen:change-session", { action: "resume" }],
  ["listen:change-session", { action: "finish" }],
  ["listen:list-analysis-presets", undefined],
  ["listen:get-analysis-preset", undefined],
  ["listen:set-analysis-preset", { presetId: "meetings" }],
  ["listen:set-analysis-preset", { presetId: null }],
  ["recovery:handle-action", { action: "resume", sessionId: "session-1" }],
  ["recovery:handle-action", { action: "finalize", sessionId: "session-1" }],
  ["recovery:hide-toast", undefined],
  ["listen:get-stranded-session", undefined],
  ["settings:toggle-content-protection", undefined],
  ["header:resize", { width: 600, height: 50 }],
  ["settings:get-content-protection-status", undefined],
  [
    "recovery:show-toast",
    {
      sessionInfo: {
        id: "session-1",
        title: "Untitled Session",
        started_at: 1764300000,
      },
      headerBounds: { x: 100, y: 20, width: 600, height: 50 },
    },
  ],
  ["settings:open-personalize-page", undefined],
  ["settings:move-window-step", { direction: "left" }],
  ["settings:move-window-step", { direction: "right" }],
  ["app:open-external", "https://example.com/source"],
  ["header:get-position", undefined],
  ["header:move-to", { x: 412, y: 8 }],
  ["listen:adjust-window-height", { height: 300, menuRoom: 0 }],
  ["ask:adjust-window-height", { height: 420, menuRoom: 0 }],
  ["listen:set-window-visibility", { visible: false }],
  ["listen:is-window-visible", undefined],
  ["settings:get-displays", undefined],
  ["settings:move-to-display", { displayId: 2 }],
  ["settings:show-permission-onboarding", undefined],
];

const sendCallsFromTheUi: [string, unknown][] = [
  ["settings:adjust-window-height", { height: 480 }],
  ["settings:show", undefined],
  ["settings:hide", undefined],
  [
    "screenshot:show",
    { base64Data: "iVBORw0KGgo=", position: { x: 300, y: 64 } },
  ],
  ["screenshot:hide", undefined],
  ["screenshot:cancel-hide", undefined],
  ["plan:set-visible", { visible: true }],
  ["plan:hide", undefined],
  ["plan:cancel-hide", undefined],
  ["header:notify-state", { state: "main" }],
  ["auth:notify-started", undefined],
];

const parsesInvoke = ([channel, payload]: [string, unknown]) => {
  const spec = Object.entries(ipcChannels.invoke).find(
    ([name]) => name === channel,
  )?.[1];
  return spec?.payload.safeParse(payload).success;
};

const parsesSend = ([channel, payload]: [string, unknown]) => {
  const spec = Object.entries(ipcChannels.send).find(
    ([name]) => name === channel,
  )?.[1];
  return spec?.payload.safeParse(payload).success;
};

describe("the IPC list", () => {
  test.each(invokeCallsFromTheUi)(
    "accepts what the UI invokes on %s",
    (channel, payload) => {
      expect(parsesInvoke([channel, payload])).toBe(true);
    },
  );

  test.each(sendCallsFromTheUi)(
    "accepts what the UI sends on %s",
    (channel, payload) => {
      expect(parsesSend([channel, payload])).toBe(true);
    },
  );

  test("names exactly the invoke and send channels the UI uses", () => {
    expect(Object.keys(ipcChannels.invoke).sort()).toEqual(
      [...new Set(invokeCallsFromTheUi.map(([name]) => name))].sort(),
    );
    expect(Object.keys(ipcChannels.send).sort()).toEqual(
      sendCallsFromTheUi.map(([name]) => name).sort(),
    );
  });

  test("the Ask defaults stay optional", () => {
    expect(
      parsesInvoke(["ask:send-question", { text: "What did they decide?" }]),
    ).toBe(true);
  });

  test.each<[string, unknown]>([
    ["header:move-to", { x: "412", y: 8 }],
    ["ask:rename-chat", { chatId: "chat-1", title: "   " }],
    ["ask:rename-chat", { chatId: "chat-1", title: "k".repeat(201) }],
    ["listen:adjust-window-height", {}],
    [
      "audio:send-mic-audio",
      { data: new Uint8Array(4), mimeType: "audio/pcm;rate=16000" },
    ],
    ["app:open-external", undefined],
    ["auth:get-current-user", "extra"],
    ["listen:change-session", { action: "stop" }],
    ["recovery:handle-action", { action: "restart", sessionId: "session-1" }],
  ])("rejects a malformed payload on %s", (channel, payload) => {
    expect(parsesInvoke([channel, payload])).toBe(false);
  });

  test("rejects a malformed payload on a send channel", () => {
    expect(parsesSend(["plan:set-visible", { visible: "yes" }])).toBe(false);
  });

  test("the header state is one of the three header views", () => {
    expect(
      ["main", "auth", "permission", "apikey"].map((state) =>
        parsesSend(["header:notify-state", { state }]),
      ),
    ).toEqual([true, true, true, false]);
  });

  test("the Listen state is one of three, and a session in progress says if it was resumed", () => {
    const parsesState = (state: unknown) =>
      ipcChannels.event["listen:state-changed"].args.safeParse([state]).success;
    expect(
      [
        { status: "beforeSession" },
        { status: "inSession", resumed: false },
        { status: "paused" },
        { status: "inSession" },
        { status: "afterSession" },
      ].map(parsesState),
    ).toEqual([true, true, true, false, false]);
  });
});
