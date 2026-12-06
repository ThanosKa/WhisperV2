import { beforeEach, describe, expect, test } from "vitest";
import { createShortcutsService } from "@/main/shortcuts/shortcuts-service";
import { registerShortcutsIpc } from "@/main/shortcuts/shortcuts-ipc";
import { electronMock } from "@/tests/setup/electron-mocks";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "@/tests/support/windows-recorder";

let windows: WindowsRecorder;

beforeEach(() => {
  windows = createWindowsRecorder({ open: ["header"], visible: ["header"] });
  registerShortcutsIpc({
    shortcutsService: createShortcutsService({
      globalShortcut: electronMock.globalShortcut,
      windows,
      ask: { toggleAskWindow: async () => undefined },
    }),
  });
});

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

describe("registerShortcutsIpc", () => {
  test("registers the shortcuts channel", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "shortcuts:toggle-all-windows-visibility",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("the Show / Hide button hides every window", async () => {
    await invoke("shortcuts:toggle-all-windows-visibility");

    expect(windows.requests).toEqual([
      { method: "toggleAllVisibility", visible: false },
    ]);
  });

  test("rejects a payload on a channel that takes none", async () => {
    await expect(
      invoke("shortcuts:toggle-all-windows-visibility", "extra"),
    ).rejects.toThrow(/shortcuts:toggle-all-windows-visibility/);

    expect(windows.requests).toEqual([]);
  });
});
