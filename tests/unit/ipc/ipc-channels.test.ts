import { describe, expect, test } from "vitest";
import { ipcChannels } from "@/shared/ipc";

const invokeCallsFromTheUi: [string, unknown[]][] = [
  ["settings:get-app-version", []],
  ["settings:open-data-folder", []],
  ["shortcuts:toggle-all-windows-visibility", []],
  ["permissions:check", []],
  ["permissions:request-microphone", []],
  ["permissions:open-system-preferences", ["screen-recording"]],
  ["auth:get-current-user", []],
  ["auth:start-webapp-auth", []],
  ["settings:sign-out", []],
  ["app:quit-application", []],
  ["settings:check-for-updates", []],
  ["settings:install-update", []],
  ["ask:send-question", ["What did they decide?", true, false]],
  ["listen:send-question-from-summary", ["Who owns the launch?"]],
  ["ask:toggle", []],
  ["ask:set-use-screen-capture", [true]],
  ["ask:close", []],
  ["ask:interrupt-stream", []],
  [
    "audio:send-mic-audio",
    [{ data: "AAAA", mimeType: "audio/pcm;rate=16000" }],
  ],
  [
    "audio:send-system-audio",
    [{ data: "BBBB", mimeType: "audio/pcm;rate=16000" }],
  ],
  ["audio:start-macos-system-audio", []],
  ["audio:stop-macos-system-audio", []],
  ["audio:is-session-active", []],
  ["listen:change-session", ["Listen"]],
  ["listen:change-session", ["Stop"]],
  ["listen:change-session", ["Resume"]],
  ["listen:change-session", ["Done"]],
  ["listen:list-analysis-presets", []],
  ["listen:get-analysis-preset", []],
  ["listen:set-analysis-preset", [{ presetId: "meetings" }]],
  ["listen:set-analysis-preset", [{ presetId: null }]],
  ["recovery:handle-action", ["resume", "session-1"]],
  ["recovery:handle-action", ["finalize", "session-1"]],
  ["listen:get-stranded-session", []],
  ["settings:toggle-content-protection", []],
  ["header:resize", [{ width: 600, height: 50 }]],
  ["settings:get-content-protection-status", []],
  [
    "recovery:show-toast",
    [
      { id: "session-1", title: "Untitled Session", started_at: 1764300000 },
      { x: 100, y: 20, width: 600, height: 50 },
    ],
  ],
  ["settings:open-personalize-page", []],
  ["settings:move-window-step", ["left"]],
  ["settings:move-window-step", ["right"]],
  ["app:open-external", ["https://example.com/source"]],
  ["header:get-position", []],
  ["header:move-to", [412, 8]],
  ["adjust-window-height", [{ winName: "ask", height: 420 }]],
  ["listen:set-window-visibility", [{ name: "listen", visible: false }]],
  ["listen:is-window-visible", ["listen"]],
  ["settings:get-displays", []],
  ["settings:move-to-display", [2]],
  ["settings:show-permission-onboarding", []],
];

const sendCallsFromTheUi: [string, unknown[]][] = [
  ["settings:show", []],
  ["settings:hide", []],
  [
    "screenshot:show",
    [{ base64Data: "iVBORw0KGgo=", position: { x: 300, y: 64 } }],
  ],
  ["screenshot:hide", []],
  ["screenshot:cancel-hide", []],
  ["plan:set-visible", [{ visible: true }]],
  ["plan:hide", []],
  ["plan:cancel-hide", []],
  ["header:notify-state", ["main"]],
  ["auth:notify-started", []],
];

const parsesInvoke = ([channel, args]: [string, unknown[]]) => {
  const spec = Object.entries(ipcChannels.invoke).find(
    ([name]) => name === channel,
  )?.[1];
  return spec?.args.safeParse(args).success;
};

const parsesSend = ([channel, args]: [string, unknown[]]) => {
  const spec = Object.entries(ipcChannels.send).find(
    ([name]) => name === channel,
  )?.[1];
  return spec?.args.safeParse(args).success;
};

describe("the IPC list", () => {
  test.each(invokeCallsFromTheUi)(
    "accepts what the UI invokes on %s",
    (channel, args) => {
      expect(parsesInvoke([channel, args])).toBe(true);
    },
  );

  test.each(sendCallsFromTheUi)(
    "accepts what the UI sends on %s",
    (channel, args) => {
      expect(parsesSend([channel, args])).toBe(true);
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

  test("the Ask defaults stay optional, as the preload fills them", () => {
    expect(parsesInvoke(["ask:send-question", ["What did they decide?"]])).toBe(
      true,
    );
  });

  test.each<[string, unknown[]]>([
    ["header:move-to", ["412", 8]],
    ["adjust-window-height", [{ winName: "ask" }]],
    [
      "audio:send-mic-audio",
      [{ data: new Uint8Array(4), mimeType: "audio/pcm;rate=16000" }],
    ],
    ["app:open-external", [undefined]],
    ["auth:get-current-user", ["extra"]],
    ["listen:change-session", ["Pause"]],
    ["recovery:handle-action", ["restart", "session-1"]],
  ])("rejects a malformed payload on %s", (channel, args) => {
    expect(parsesInvoke([channel, args])).toBe(false);
  });

  test("rejects a malformed payload on a send channel", () => {
    expect(parsesSend(["plan:set-visible", [{ visible: "yes" }]])).toBe(false);
  });
});
