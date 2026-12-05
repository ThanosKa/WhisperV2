const { edit, dropLines } = require("../lib/edit");

module.exports = function deleteDeadChannels() {
  edit({
    id: "D-IPC-01",
    file: "src/shared/ipc.ts",
    changes: [
      [
        `  "settings:get-auto-update": { args: none, result: result<boolean>() },
  "settings:set-auto-update": {
    args: z.tuple([z.boolean()]),
    result: result<Outcome>(),
  },
`,
        "",
      ],
    ],
  });
  edit({
    id: "D-IPC-04",
    file: "src/shared/ipc.ts",
    changes: [
      [
        `  "model:re-initialize-state": {
    args: none,
    result: result<{ success: true }>(),
  },
`,
        "",
      ],
    ],
  });
  dropLines({
    id: "D-IPC-05",
    file: "src/shared/ipc.ts",
    start: `"reset-auth-state"`,
  });
  dropLines({
    id: "D-IPC-15",
    file: "src/shared/ipc.ts",
    start: `"cancel-hide-settings-window"`,
  });
  edit({
    id: "D-IPC-06",
    file: "src/shared/ipc.ts",
    changes: [
      [
        `  "header-animation-finished": {
    args: z.tuple([z.enum(["hidden", "visible"])]),
  },
`,
        "",
      ],
    ],
  });
  dropLines({
    id: "D-IPC-08",
    file: "src/shared/ipc.ts",
    start: `"click-through-toggled"`,
  });
  dropLines({
    id: "D-IPC-09",
    file: "src/shared/ipc.ts",
    start: `"settings-updated"`,
  });
  dropLines({
    id: "D-IPC-07",
    file: "src/shared/ipc.ts",
    start: `"ask:showTextInput"`,
  });
  dropLines({
    id: "D-IPC-11",
    file: "src/shared/ipc.ts",
    start: `"recovery-toast:hide"`,
  });

  edit({
    id: "D-IPC-04",
    file: "src/preload/preload.ts",
    changes: [
      [
        `  model: {
    reInitializeState: () =>
      invoke({ channel: "model:re-initialize-state", args: [] }),
  },

`,
        "",
      ],
    ],
  });
  dropLines({
    id: "D-IPC-05",
    file: "src/preload/preload.ts",
    start: "resetAuthState",
  });
  edit({
    id: "D-IPC-15",
    file: "src/preload/preload.ts",
    changes: [
      [
        `    cancelHide: () =>
      send({ channel: "cancel-hide-settings-window", args: [] }),
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-IPC-04",
    file: "src/main/app-ipc.ts",
    changes: [
      [
        `  handle({
    channel: "model:re-initialize-state",
    handler: async () => ({ success: true }),
  });
`,
        "",
      ],
    ],
  });
  edit({
    id: "D-IPC-05",
    file: "src/main/auth/auth-ipc.ts",
    changes: [
      [
        `  handle({
    channel: "reset-auth-state",
    handler: async () => ({ success: true }),
  });
`,
        "",
      ],
    ],
  });
  edit({
    id: "D-IPC-15",
    file: "src/main/window/window-ipc.ts",
    changes: [
      [
        `  on({
    channel: "cancel-hide-settings-window",
    listener: () => windowManager.cancelHideSettingsWindow(),
  });
`,
        "",
      ],
    ],
  });
  edit({
    id: "D-IPC-06",
    file: "src/main/window/window-ipc.ts",
    changes: [
      [
        `  on({
    channel: "header-animation-finished",
    listener: (state) => windowManager.handleHeaderAnimationFinished(state),
  });
`,
        "",
      ],
    ],
  });
  edit({
    id: "D-IPC-15",
    file: "src/main/window/window-manager.ts",
    changes: [
      [
        `const cancelHideSettingsWindow = () => {
  requestVisibility({ name: "settings", visible: true });
};

`,
        "",
      ],
    ],
  });
  dropLines({
    id: "D-IPC-15",
    file: "src/main/window/window-manager.ts",
    start: "  cancelHideSettingsWindow,",
  });
  edit({
    id: "D-IPC-06",
    file: "src/main/window/window-manager.ts",
    changes: [
      [
        `const handleHeaderAnimationFinished = (state: string) => {
  const header = windowPool.get("header");
  if (!header || header.isDestroyed()) return;

  if (state === "hidden") {
    header.hide();
  } else if (state === "visible") {
    updateChildWindowLayouts(false);
  }
};

`,
        "",
      ],
    ],
  });
  dropLines({
    id: "D-IPC-06",
    file: "src/main/window/window-manager.ts",
    start: "  handleHeaderAnimationFinished,",
  });

  edit({
    id: "D-IPC-08",
    file: "src/main/shortcuts/shortcuts-service.ts",
    changes: [
      [
        `      windows.send({
        window: "header",
        channel: "click-through-toggled",
        args: [mouseEventsIgnored],
      });
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-IPC-09",
    file: "src/main/settings/settings-service.ts",
    changes: [
      [
        `type SettingsEvent = "settings-updated" | "presets-updated";`,
        `type SettingsEvent = "presets-updated";`,
      ],
      [
        `      notify({ event: "settings-updated", args: [newSettings] });\n`,
        "",
      ],
    ],
  });

  edit({
    id: "D-IPC-01",
    file: "src/main/settings/settings-ipc.ts",
    changes: [
      [
        `export function registerSettingsIpc({
  settingsService,
}: {
  settingsService: Pick<
    SettingsService,
    "getAutoUpdateSetting" | "setAutoUpdateSetting"
  >;
}) {
  handle({
    channel: "settings:get-auto-update",
    handler: () => settingsService.getAutoUpdateSetting(),
  });
  handle({
    channel: "settings:set-auto-update",
    handler: (isEnabled) => settingsService.setAutoUpdateSetting({ isEnabled }),
  });
`,
        `export function registerSettingsIpc() {
`,
      ],
      [`import type { SettingsService } from "./settings-service";\n`, ""],
    ],
  });
  edit({
    id: "D-IPC-01",
    file: "src/main/register-ipc.ts",
    changes: [
      [`  Parameters<typeof registerSettingsIpc>[0] &\n`, ""],
      [
        `  registerSettingsIpc({ settingsService });`,
        `  registerSettingsIpc();`,
      ],
    ],
  });
  edit({
    id: "D-IPC-03",
    file: "src/main/settings/settings-service.ts",
    changes: [
      [
        `  async function getAutoUpdateSetting(): Promise<boolean> {
    try {
      return repository.getAutoUpdate({ userId: uid() });
    } catch (error) {
      log.error({ err: error }, "Error getting auto update setting");
      return true;
    }
  }

  async function setAutoUpdateSetting({
    isEnabled,
  }: {
    isEnabled: boolean;
  }): Promise<Outcome> {
    try {
      repository.setAutoUpdate({ userId: uid(), isEnabled });
      return { success: true };
    } catch (error) {
      log.error({ err: error }, "Error setting auto update setting");
      return { success: false, error: errorMessage(error) };
    }
  }

`,
        "",
      ],
      [`    getAutoUpdateSetting,\n    setAutoUpdateSetting,\n`, ""],
    ],
  });
  edit({
    id: "D-IPC-03",
    file: "src/main/settings/settings-repository.ts",
    changes: [
      [
        `const AutoUpdateRowSchema = z.object({
  auto_update_enabled: z.number().nullable(),
});

`,
        "",
      ],
      [`import { nowSeconds } from "@/main/db/now-seconds";\n`, ""],
      [
        `  return { getPresets, getAutoUpdate, setAutoUpdate };`,
        `  return { getPresets };`,
      ],
    ],
  });
  const repo = "src/main/settings/settings-repository.ts";
  dropLines({
    id: "D-IPC-03",
    file: repo,
    start: "  function getAutoUpdate(",
    before: "  return { getPresets",
  });
};
