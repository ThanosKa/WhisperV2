import { describe, expect, test } from "vitest";
import { ipcChannels } from "@/shared/ipc-channels";

const channelName = /^[a-z]+:[a-z]+(-[a-z]+)*$/;

const invoke = Object.keys(ipcChannels.invoke);
const send = Object.keys(ipcChannels.send);
const event = Object.keys(ipcChannels.event);

const relays = [
  "auth:notify-started",
  "recovery:show-toast",
  "settings:show-permission-onboarding",
];

describe("IPC channel names", () => {
  test.each([
    ["invoke", invoke],
    ["send", send],
    ["event", event],
  ])("every %s channel is named feature:kebab-action", (_kind, names) => {
    expect(names.filter((name) => !channelName.test(name))).toEqual([]);
  });

  test("no channel is both an invoke and a send", () => {
    expect(invoke.filter((name) => send.includes(name))).toEqual([]);
  });

  test("an event shares its name with a renderer channel only when main relays it", () => {
    const shared = event.filter(
      (name) => invoke.includes(name) || send.includes(name),
    );
    expect(shared.toSorted()).toEqual(relays);
  });

  test("the pattern refuses the old names", () => {
    expect(
      [
        "close-window",
        "listen:startSession",
        "stt:limit_reached",
        "window:set_visibility",
        "Settings:show",
        "settings:",
      ].filter((name) => channelName.test(name)),
    ).toEqual([]);
  });
});
