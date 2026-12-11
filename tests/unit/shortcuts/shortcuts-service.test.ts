import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  createShortcutsService,
  type ShortcutsServiceDependencies,
} from "@/main/shortcuts/shortcuts-service";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "@/tests/support/windows-recorder";

const { logLines } = vi.hoisted(() => ({
  logLines: [] as Record<string, unknown>[],
}));

vi.mock("@/main/logger/logger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/main/logger/logger")>();
  return {
    ...actual,
    logger: actual.createLogger({
      level: "debug",
      pretty: false,
      destination: {
        write: (line: string) => void logLines.push(JSON.parse(line)),
      },
    }),
  };
});

type GlobalShortcut = ShortcutsServiceDependencies["globalShortcut"];

function createFakeGlobalShortcut() {
  const registered = new Map<string, () => void>();
  const globalShortcut: GlobalShortcut = {
    register: (accelerator, callback) => {
      registered.set(accelerator, callback);
      return true;
    },
    unregisterAll: () => registered.clear(),
  };
  const press = (accelerator: string) => {
    const callback = registered.get(accelerator);
    if (!callback) throw new Error(`${accelerator} is not registered`);
    callback();
  };
  return { globalShortcut, keys: () => [...registered.keys()].sort(), press };
}

let windows: WindowsRecorder;
let keyboard: ReturnType<typeof createFakeGlobalShortcut>;
let askToggles: (boolean | undefined)[];

const launch = () =>
  createShortcutsService({
    globalShortcut: keyboard.globalShortcut,
    windows,
    ask: {
      toggleAskWindow: async (options) => {
        askToggles.push(options?.fromShortcut);
      },
    },
  });

beforeEach(() => {
  windows = createWindowsRecorder({ open: ["header"], visible: ["header"] });
  keyboard = createFakeGlobalShortcut();
  askToggles = [];
  logLines.length = 0;
});

const ALL_KEYS = [
  "CommandOrControl+Up",
  "CommandOrControl+Down",
  "CommandOrControl+Left",
  "CommandOrControl+Right",
  "CommandOrControl+\\",
  "CommandOrControl+M",
  "CommandOrControl+Enter",
  "CommandOrControl+Shift+Left",
  "CommandOrControl+Shift+Right",
].sort();

describe("shortcutsService", () => {
  test("registers the app shortcuts, and leaves Cmd+[ and Cmd+] to other apps", () => {
    launch().registerShortcuts();

    expect(keyboard.keys()).toEqual(ALL_KEYS);
    expect(keyboard.keys()).not.toContain("CommandOrControl+[");
    expect(keyboard.keys()).not.toContain("CommandOrControl+]");
  });

  test("hiding the windows keeps only Show / Hide, and showing them brings the rest back", () => {
    const shortcutsService = launch();
    shortcutsService.registerShortcuts();

    keyboard.press("CommandOrControl+\\");
    expect(keyboard.keys()).toEqual(["CommandOrControl+\\"]);

    keyboard.press("CommandOrControl+\\");
    expect(keyboard.keys()).toEqual(ALL_KEYS);
    expect(windows.requests).toEqual([
      { method: "toggleAllVisibility", visible: false },
      { method: "toggleAllVisibility", visible: true },
    ]);
  });

  test("with the header already hidden by other means, one press shows the windows", () => {
    launch().registerShortcuts();
    windows.toggleAllVisibility({ visible: false });
    windows.requests.length = 0;

    keyboard.press("CommandOrControl+\\");

    expect(windows.isVisible({ window: "header" })).toBe(true);
    expect(windows.requests).toEqual([
      { method: "toggleAllVisibility", visible: true },
    ]);
    expect(keyboard.keys()).toEqual(ALL_KEYS);
  });

  test("the move keys move the header a step, or snap it to an edge, only while it is visible", () => {
    launch().registerShortcuts();

    keyboard.press("CommandOrControl+Up");
    keyboard.press("CommandOrControl+Shift+Left");
    windows.setVisibility({ window: "header", visible: false });
    keyboard.press("CommandOrControl+Down");
    keyboard.press("CommandOrControl+Shift+Right");

    expect(windows.requests).toEqual([
      { method: "moveStep", direction: "up" },
      { method: "moveToEdge", direction: "left" },
      { method: "setVisibility", window: "header", visible: false },
    ]);
  });

  test("each move key moves the header its own way, and Shift snaps it to that edge", () => {
    launch().registerShortcuts();

    for (const key of [
      "Up",
      "Down",
      "Left",
      "Right",
      "Shift+Left",
      "Shift+Right",
    ])
      keyboard.press(`CommandOrControl+${key}`);

    expect(windows.requests).toEqual([
      { method: "moveStep", direction: "up" },
      { method: "moveStep", direction: "down" },
      { method: "moveStep", direction: "left" },
      { method: "moveStep", direction: "right" },
      { method: "moveToEdge", direction: "left" },
      { method: "moveToEdge", direction: "right" },
    ]);
  });

  test("click-through turns on and off", () => {
    launch().registerShortcuts();

    keyboard.press("CommandOrControl+M");
    keyboard.press("CommandOrControl+M");

    expect(
      windows.requests.filter(
        (request) => request.method === "setIgnoreMouseEvents",
      ),
    ).toEqual([
      { method: "setIgnoreMouseEvents", window: "header", ignore: true },
      { method: "setIgnoreMouseEvents", window: "header", ignore: false },
    ]);
  });

  test("Cmd+Enter opens Ask", () => {
    launch().registerShortcuts();

    keyboard.press("CommandOrControl+Enter");

    expect(askToggles).toEqual([true]);
  });

  test("a key that fails to register leaves the others registered", () => {
    const register = keyboard.globalShortcut.register;
    keyboard.globalShortcut.register = (accelerator, callback) => {
      if (accelerator === "CommandOrControl+M") throw new Error("taken");
      return register(accelerator, callback);
    };

    launch().registerShortcuts();

    expect(keyboard.keys()).toEqual(
      ALL_KEYS.filter((key) => key !== "CommandOrControl+M"),
    );
  });

  test("registering again while the windows are hidden keeps only Show / Hide", () => {
    const shortcutsService = launch();
    shortcutsService.registerShortcuts();
    keyboard.press("CommandOrControl+\\");

    shortcutsService.registerShortcuts();

    expect(keyboard.keys()).toEqual(["CommandOrControl+\\"]);
  });

  test("a key another app holds is logged with its action, and the others still register", () => {
    const register = keyboard.globalShortcut.register;
    keyboard.globalShortcut.register = (accelerator, callback) =>
      accelerator === "CommandOrControl+Enter"
        ? false
        : register(accelerator, callback);

    launch().registerShortcuts();

    expect(keyboard.keys()).toEqual(
      ALL_KEYS.filter((key) => key !== "CommandOrControl+Enter"),
    );
    expect(logLines.filter((line) => line.action === "nextStep")).toMatchObject(
      [{ level: 40, accelerator: "CommandOrControl+Enter" }],
    );
  });
});
