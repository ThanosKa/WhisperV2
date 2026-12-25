const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { edit, dropLines, finish } = require("./lib/edit");

const root = path.join(__dirname, "..", "..");

function dropToEnd({ file, id, start }) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const at = text.indexOf(start);
  edit({ file, id, changes: [[at === -1 ? start : text.slice(at), ""]] });
}

edit({
  file: "src/main/window/window-manager.ts",
  id: "windows.executeJavaScript",
  changes: [
    [
      `  executeJavaScript: ({
    window,
    code,
  }: {
    window: WindowName;
    code: string;
  }): Promise<unknown> => {
    const win = registry.get(window);
    if (!win || win.webContents.isDestroyed())
      return Promise.resolve(undefined);
    return win.webContents.executeJavaScript(code);
  },
`,
      "",
    ],
  ],
});
edit({
  file: "tests/support/windows-recorder.ts",
  id: "windows.executeJavaScript",
  changes: [
    [
      `    executeJavaScript({ window, code }) {
      requests.push({ method: "executeJavaScript", window, code });
      return Promise.resolve(undefined);
    },
`,
      "",
    ],
  ],
});
edit({
  file: "tests/support/fake-electron-window.ts",
  id: "webContents.executeJavaScript stub",
  changes: [[`    executeJavaScript: vi.fn(() => Promise.resolve()),\n`, ""]],
});

edit({
  file: "src/shared/ipc.ts",
  id: "settings:getCurrentShortcuts",
  changes: [
    [`  type Keybinds,\n`, ""],
    [
      `  "settings:getCurrentShortcuts": { args: none, result: result<Keybinds>() },\n`,
      "",
    ],
  ],
});
edit({
  file: "src/preload/preload.ts",
  id: "settings:getCurrentShortcuts",
  changes: [
    [
      `    getCurrentShortcuts: () =>
      invoke({ channel: "settings:getCurrentShortcuts", args: [] }),
`,
      "",
    ],
  ],
});
edit({
  file: "src/main/shortcuts/shortcuts-ipc.ts",
  id: "settings:getCurrentShortcuts",
  changes: [
    [
      `  shortcutsService: Pick<
    ShortcutsService,
    "loadKeybinds" | "toggleAllWindowsVisibility"
  >;`,
      `  shortcutsService: Pick<ShortcutsService, "toggleAllWindowsVisibility">;`,
    ],
    [
      `  handle({
    channel: "settings:getCurrentShortcuts",
    handler: () => shortcutsService.loadKeybinds(),
  });
`,
      "",
    ],
  ],
});
edit({
  file: "tests/unit/preload/preload.test.ts",
  id: "settings:getCurrentShortcuts",
  changes: [[`    "getCurrentShortcuts",\n`, ""]],
});
edit({
  file: "tests/unit/ipc/ipc-channels.test.ts",
  id: "settings:getCurrentShortcuts",
  changes: [[`  ["settings:getCurrentShortcuts", []],\n`, ""]],
});
edit({
  file: "tests/unit/shortcuts/shortcuts-ipc.test.ts",
  id: "settings:getCurrentShortcuts",
  changes: [
    [
      `  test("registers the two shortcuts channels", () => {`,
      `  test("registers the shortcuts channel", () => {`,
    ],
    [`      "settings:getCurrentShortcuts",\n`, ""],
  ],
});
dropLines({
  file: "tests/unit/shortcuts/shortcuts-ipc.test.ts",
  id: "settings:getCurrentShortcuts",
  start: `test("answers the keybinds the header and Settings windows show"`,
  before: `test("the Show / Hide button hides every window"`,
});

dropLines({
  file: "src/shared/ipc-types.ts",
  id: "KEYBIND_ACTIONS moves to shared/keybinds.ts",
  start: "export const KEYBIND_ACTIONS = [",
  end: "export type Keybinds = Record<KeybindAction, string>;",
});
dropLines({
  file: "src/main/shortcuts/shortcuts-service.ts",
  id: "loadKeybinds becomes KEYBINDS (R29)",
  start: "  function loadKeybinds(): Keybinds {",
  end: "  }",
});
dropLines({
  file: "tests/unit/shortcuts/shortcuts-service.test.ts",
  id: "loadKeybinds becomes KEYBINDS (R29)",
  start: `test("shows the windows the keybinds they display"`,
  before: `test("hiding the windows keeps only Show / Hide`,
});
dropLines({
  file: "src/main/shortcuts/shortcuts-service.ts",
  id: "shortcutsService.unregisterAll (no caller)",
  start: "  function unregisterAll(): void {",
  end: "  }",
});

dropToEnd({
  file: "src/renderer/header/main-header-state.ts",
  id: "header KEY_SYMBOLS becomes keyCaps",
  start: "export type ShortcutKey =",
});
dropToEnd({
  file: "src/renderer/settings/settings-state.ts",
  id: "Settings KEY_SYMBOLS becomes keyCaps",
  start: "const KEY_SYMBOLS: Record<string, string> = {",
});
edit({
  file: "tests/unit/renderer/header-state.test.ts",
  id: "header KEY_SYMBOLS becomes keyCaps",
  changes: [[`  headerShortcutKeys,\n`, ""]],
});
dropLines({
  file: "tests/unit/renderer/header-state.test.ts",
  id: "header KEY_SYMBOLS becomes keyCaps",
  start: `describe("headerShortcutKeys", () => {`,
  before: `describe("the permission setup", () => {`,
});
edit({
  file: "tests/unit/renderer/settings-state.test.ts",
  id: "Settings KEY_SYMBOLS becomes keyCaps",
  changes: [[`  shortcutKeys,\n`, ""]],
});
dropLines({
  file: "tests/unit/renderer/settings-state.test.ts",
  id: "Settings KEY_SYMBOLS becomes keyCaps",
  start: `describe("shortcutKeys", () => {`,
  before: `describe("nextUpdateStatus", () => {`,
});

edit({
  file: "src/renderer/header/permission-setup.tsx",
  id: "onboarding Cmd+R Clear (no such shortcut)",
  changes: [
    [
      `  {
    title: "Clear",
    description: "Clear current conversation and reload",
    shortcuts: ["⌘", "R"],
  },
`,
      "",
    ],
  ],
});

finish();

const deleted = [
  "executeJavaScript",
  "getCurrentShortcuts",
  "loadKeybinds",
  "Keybinds",
  "KEY_SYMBOLS",
  "headerShortcutKeys",
  "shortcutKeys",
  "registerToggleVisibilityOnly",
  "EDGE_SNAPS",
];
let remaining = "";
try {
  remaining = execFileSync(
    "git",
    [
      "grep",
      "-n",
      "--untracked",
      "-E",
      `(^|[^[:alnum:]_])(${deleted.join("|")})([^[:alnum:]_]|$)`,
      "--",
      "src",
      "tests",
      "whisper_web",
      "*.md",
      ":!whisper_web/node_modules",
      ":!**/*.snap",
    ],
    { cwd: root, encoding: "utf8" },
  );
} catch (err) {
  if (err.status !== 1) throw err;
}
if (remaining) {
  process.stderr.write(`Still referenced, rewire by hand:\n${remaining}`);
  process.exit(1);
}
