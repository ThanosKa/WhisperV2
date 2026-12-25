const { edit, dropLines, replaceFile } = require("../lib/edit");

module.exports = function deleteDeadChannelCallers() {
  edit({
    id: "D-IPC-04",
    file: "src/renderer/header/header.tsx",
    changes: [[`    await window.api.model.reInitializeState();\n`, ""]],
  });
  edit({
    id: "D-IPC-05",
    file: "src/renderer/header/auth-header.tsx",
    changes: [
      [
        `  const reset = () => {
    window.api.common
      .resetAuthState()
      .then(() => {
        setLoggingIn(false);
        setRefreshShown(false);
      })
      .catch(() => undefined);
  };`,
        `  const reset = () => {
    setLoggingIn(false);
    setRefreshShown(false);
  };`,
      ],
    ],
  });
  edit({
    id: "D-IPC-15",
    file: "src/renderer/settings/settings.tsx",
    changes: [
      [
        `        window.api.settings.cancelHide();`,
        `        window.api.settings.show();`,
      ],
    ],
  });
  edit({
    id: "D-IPC-11",
    file: "src/renderer/recovery-toast/recovery-toast.tsx",
    changes: [
      [
        `  useIpcEvent({
    channel: "recovery-toast:hide",
    listener: () => dispatch({ kind: "fadeOut" }),
  });
`,
        "",
      ],
    ],
  });

  const channelList = "tests/unit/ipc/ipc-channels.test.ts";
  for (const [id, start] of [
    ["D-IPC-01", `["settings:get-auto-update", []],`],
    ["D-IPC-01", `["settings:set-auto-update", [false]],`],
    ["D-IPC-05", `["reset-auth-state", []],`],
    ["D-IPC-04", `["model:re-initialize-state", []],`],
    ["D-IPC-15", `["cancel-hide-settings-window", []],`],
    ["D-IPC-06", `["header-animation-finished", ["hidden"]],`],
  ]) {
    dropLines({ id, file: channelList, start });
  }

  edit({
    id: "D-IPC-04",
    file: "tests/unit/main/app-ipc.test.ts",
    changes: [
      [
        `  test("registers quit and the model reset", () => {`,
        `  test("registers quit", () => {`,
      ],
      [
        `    expect(channelsRegisteredWith("handle")).toEqual([
      "model:re-initialize-state",
      "quit-application",
    ]);`,
        `    expect(channelsRegisteredWith("handle")).toEqual(["quit-application"]);`,
      ],
      [
        `
  test("the model reset answers success and does nothing else: the models live on the server", async () => {
    registerAppIpc({ quit: () => undefined });

    await expect(
      fromRenderer({ method: "handle", channel: "model:re-initialize-state" }),
    ).resolves.toEqual({ success: true });
  });
`,
        "",
      ],
    ],
  });

  dropLines({
    id: "D-IPC-15",
    file: "tests/unit/window/window-ipc.test.ts",
    start: `"cancel-hide-settings-window",`,
  });
  dropLines({
    id: "D-IPC-06",
    file: "tests/unit/window/window-ipc.test.ts",
    start: `"header-animation-finished",`,
  });

  dropLines({
    id: "D-IPC-05",
    file: "tests/unit/auth/auth-ipc.test.ts",
    start: `      "reset-auth-state",`,
  });
  edit({
    id: "D-IPC-05",
    file: "tests/unit/auth/auth-ipc.test.ts",
    changes: [
      [
        `registers the four sign-in channels`,
        `registers the three sign-in channels`,
      ],
      [
        `
  test("resetting the auth state is left to the renderer", async () => {
    await expect(invoke("reset-auth-state")).resolves.toEqual({
      success: true,
    });
  });
`,
        "",
      ],
    ],
  });

  const preload = "tests/unit/preload/preload.test.ts";
  edit({
    id: "D-IPC-12",
    file: preload,
    changes: [
      [
        `  platform: ["isLinux", "isMacOS", "isWindows", "platform"],`,
        `  platform: ["isLinux", "isMacOS"],`,
      ],
      [
        `    expect(api.platform).toMatchObject({
      platform: process.platform,
      isMacOS: process.platform === "darwin",
    });`,
        `    expect(api.platform).toEqual({
      isLinux: process.platform === "linux",
      isMacOS: process.platform === "darwin",
    });`,
      ],
    ],
  });
  edit({
    id: "D-IPC-05",
    file: preload,
    changes: [[`    "resetAuthState",\n`, ""]],
  });
  edit({
    id: "D-IPC-15",
    file: preload,
    changes: [
      [
        `    "show",\n    "cancelHide",\n    "hide",\n    "getAppVersion",`,
        `    "show",\n    "hide",\n    "getAppVersion",`,
      ],
      [
        `    ["settings", "cancelHide", [], "cancel-hide-settings-window", []],\n`,
        "",
      ],
    ],
  });
  edit({
    id: "D-IPC-04",
    file: preload,
    changes: [
      [`  model: ["reInitializeState"],\n`, ""],
      [
        `    ["model", "reInitializeState", [], "model:re-initialize-state", []],\n`,
        "",
      ],
    ],
  });
  edit({
    id: "D-IPC-11",
    file: preload,
    changes: [
      [
        `      const unsubscribe = method({ namespace: "events", name: "on" })({
        channel: "recovery-toast:hide",`,
        `      const unsubscribe = method({ namespace: "events", name: "on" })({
        channel: "auth-started",`,
      ],
      [
        `      const registered = registeredListener("recovery-toast:hide");`,
        `      const registered = registeredListener("auth-started");`,
      ],
      [
        `        ["recovery-toast:hide", registered],`,
        `        ["auth-started", registered],`,
      ],
    ],
  });

  edit({
    id: "D-IPC-08",
    file: "tests/unit/shortcuts/shortcuts-service.test.ts",
    changes: [
      [
        `  test("click-through turns on and off, and tells the header each time", () => {`,
        `  test("click-through turns on and off", () => {`,
      ],
      [
        `    expect(
      windows.argsSentTo({
        window: "header",
        channel: "click-through-toggled",
      }),
    ).toEqual([[true], [false]]);
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-IPC-09",
    file: "tests/unit/settings/settings-service.test.ts",
    changes: [
      [
        `  test("tells the Settings window and a visible Listen window once the debounce ends, once per burst", async () => {
    const settingsService = launch();
    await settingsService.saveSettings({ fontSize: 17 });
    await settingsService.saveSettings({ fontSize: 18 });
    expect(windows.eventsTo("settings")).toEqual([]);

    vi.advanceTimersByTime(300);

    const updated = ["settings-updated", { fontSize: 18 }];
    expect(windows.eventsTo("settings")).toEqual([updated]);
    expect(windows.eventsTo("listen")).toEqual([updated]);
    expect(windows.eventsTo("header")).toEqual([]);
  });

  test("skips a hidden Listen window", async () => {
    windows.setVisibility({ window: "listen", visible: false });

    await launch().saveSettings({ fontSize: 18 });
    vi.advanceTimersByTime(300);

    expect(windows.eventsTo("settings")).toHaveLength(1);
    expect(windows.eventsTo("listen")).toEqual([]);
  });`,
        `  test("tells the Settings window and a visible Listen window once the debounce ends, once per burst", () => {
    const settingsService = launch();
    settingsService.notifyPresetUpdate({ action: "updated", presetId: "a1" });
    settingsService.notifyPresetUpdate({ action: "updated", presetId: "a2" });
    expect(windows.eventsTo("settings")).toEqual([]);

    vi.advanceTimersByTime(300);

    const updated = ["presets-updated", { action: "updated", presetId: "a2" }];
    expect(windows.eventsTo("settings")).toEqual([updated]);
    expect(windows.eventsTo("listen")).toEqual([updated]);
    expect(windows.eventsTo("header")).toEqual([]);
  });

  test("skips a hidden Listen window", () => {
    windows.setVisibility({ window: "listen", visible: false });

    launch().notifyPresetUpdate({ action: "updated", presetId: "a1" });
    vi.advanceTimersByTime(300);

    expect(windows.eventsTo("settings")).toHaveLength(1);
    expect(windows.eventsTo("listen")).toEqual([]);
  });`,
      ],
    ],
  });
  edit({
    id: "D-IPC-03",
    file: "tests/unit/settings/settings-service.test.ts",
    changes: [
      [
        `  test("keeps each user's auto-update choice, enabled until they turn it off", async () => {
    const settingsService = launch();
    expect(await settingsService.getAutoUpdateSetting()).toBe(true);

    expect(
      await settingsService.setAutoUpdateSetting({ isEnabled: false }),
    ).toEqual({ success: true });

    expect(await settingsService.getAutoUpdateSetting()).toBe(false);
    user = bob;
    expect(await settingsService.getAutoUpdateSetting()).toBe(true);
  });

`,
        "",
      ],
    ],
  });
  edit({
    id: "D-IPC-03",
    file: "tests/unit/db/repositories.test.ts",
    changes: [
      [
        `  test("auto update is kept per user and defaults to on", () => {
    const settings = createSettingsRepository({ db });
    createUserRepository({ db }).findOrCreate(newUser("ann"));

    expect(settings.getAutoUpdate({ userId: "ann" })).toBe(true);
    settings.setAutoUpdate({ userId: "ann", isEnabled: false });
    expect(settings.getAutoUpdate({ userId: "ann" })).toBe(false);
    expect(settings.getAutoUpdate({ userId: "bob" })).toBe(true);
  });

`,
        "",
      ],
    ],
  });
  replaceFile({
    id: "D-IPC-01",
    file: "tests/unit/settings/settings-ipc.test.ts",
    text: 'import { beforeEach, describe, expect, test } from "vitest";\nimport { registerSettingsIpc } from "@/main/settings/settings-ipc";\nimport { electronMock } from "@/tests/setup/electron-mocks";\nimport {\n  channelsRegisteredWith,\n  fromRenderer,\n} from "@/tests/support/from-renderer";\n\nbeforeEach(() => {\n  registerSettingsIpc();\n});\n\nconst invoke = (channel: string, ...args: unknown[]) =>\n  fromRenderer({ method: "handle", channel, args });\n\ndescribe("registerSettingsIpc", () => {\n  test("registers the two Settings channels", () => {\n    expect(channelsRegisteredWith("handle")).toEqual([\n      "settings:get-app-version",\n      "settings:open-db-path",\n    ]);\n    expect(channelsRegisteredWith("on")).toEqual([]);\n  });\n\n  test("answers the app\'s version and opens the database folder", async () => {\n    await expect(invoke("settings:get-app-version")).resolves.toBe("1.7.0");\n\n    await expect(invoke("settings:open-db-path")).resolves.toEqual({\n      success: true,\n    });\n    expect(electronMock.shell.openPath).toHaveBeenCalledWith(\n      "/mock/app/path/userData",\n    );\n  });\n});\n',
  });
};
