const { edit, insertAfter } = require("../lib/edit");

module.exports = function deleteDeadTestCode() {
  edit({
    id: "D-REN-20/21/22",
    file: "tests/unit/renderer/ask-state.test.ts",
    changes: [
      [`  answerCitations,\n  askHeader,`, `  askHeader,`],
      [`  shownAnswers,\n  typewriterDelay,\n  wordsDue,`, `  wordsDue,`],
      [
        `
  test("types fast: 1 ms for the first word, falling off with each word", () => {
    expect(typewriterDelay({ wordIndex: 0 })).toBe(1);
    expect(typewriterDelay({ wordIndex: 30 })).toBeCloseTo(0.3679, 4);
  });
`,
        "",
      ],
    ],
  });

  insertAfter({
    id: "D-REN-20/21",
    file: "tests/unit/renderer/ask-state.test.ts",
    anchor: `  actions.reduce((state, action) => askReducer({ state, action }), from);
`,
    text: `
const shownAnswers = ({ state }: { state: AskView }) =>
  state.thread.flatMap((item) =>
    item.kind === "answer"
      ? [{ id: item.id, text: item.text.slice(0, item.shown), done: item.done }]
      : [],
  );

const answerCitations = ({ state }: { state: AskView }) =>
  state.thread.flatMap((item) =>
    item.kind === "answer"
      ? [{ id: item.id, sources: item.sources, links: item.citationLinks }]
      : [],
  );
`,
  });

  edit({
    id: "D-REN-23/24/25",
    file: "tests/unit/renderer/header-state.test.ts",
    changes: [
      [`  microphoneGranted,\n  needsRequest,\n`, ""],
      [
        `      disabled: true,
      action: "back-to-permissions",`,
        `      disabled: true,
      action: "continue",`,
      ],
      [
        `
  test("asks macOS for a permission it has not granted, of any other status", () => {
    expect(needsRequest({ status: "granted" })).toBe(false);
    for (const status of [
      "not-determined",
      "denied",
      "restricted",
      "unknown",
    ] as const) {
      expect(needsRequest({ status })).toBe(true);
    }
  });

  test("the microphone counts as granted when macOS's answer says so", () => {
    expect(
      microphoneGranted({ result: { success: true, status: "granted" } }),
    ).toBe(true);
    expect(microphoneGranted({ result: { success: true } })).toBe(true);
    expect(
      microphoneGranted({ result: { success: false, status: "denied" } }),
    ).toBe(false);
    expect(
      microphoneGranted({ result: { success: false, error: "Not supported" } }),
    ).toBe(false);
  });
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-REN-26",
    file: "tests/unit/renderer/settings-state.test.ts",
    changes: [
      [
        `
  test("puts the up-down arrow last (the Lit view kept the empty key the plus left behind)", () => {
    expect(
      shortcutKeys({ accelerator: "CommandOrControl+↕", isMac: true }),
    ).toEqual(["⌘", "", "↕"]);
  });
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-REN-06/07/39",
    file: "tests/unit/renderer/theme.test.ts",
    changes: [
      [
        `import { z } from "zod";
import {
  colorDifferenceOver,
  parseCssColor,
  type Rgba,
} from "@/tests/support/color-difference";
`,
        "",
      ],
      [
        `const BEFORE_FILE = "tests/unit/renderer/theme-literals.before.json";
const Before = z.object({
  merges: z.array(z.object({ from: z.string(), token: z.string() })),
});

const SURFACES: Rgba[] = [
  { r: 0, g: 0, b: 0, alpha: 1 },
  { r: 255, g: 255, b: 255, alpha: 1 },
  { r: 102, g: 102, b: 102, alpha: 1 },
];
const MERGE_LIMIT = 2;

`,
        "",
      ],
      [
        `function worstDifference({
  first,
  second,
}: {
  first: Rgba;
  second: Rgba;
}): number {
  return Math.max(
    ...SURFACES.map((surface) =>
      colorDifferenceOver({ first, second, surface }),
    ),
  );
}

`,
        "",
      ],
      [
        `  const before = Before.parse(JSON.parse(read(BEFORE_FILE)));
  const tokens = themeTokens();

  test("every recorded merge is under the limit over every surface", () => {
    const over = before.merges.flatMap((merge) => {
      const from = parseCssColor(merge.from);
      const to = parseCssColor(tokens.get(merge.token) ?? "");
      if (!from || !to)
        return [\`\${merge.from} -> --\${merge.token}: not a color\`];
      const difference = worstDifference({ first: from, second: to });
      return difference < MERGE_LIMIT
        ? []
        : [\`\${merge.from} -> --\${merge.token}: ΔE \${difference.toFixed(2)}\`];
    });
    expect(over).toEqual([]);
  });

`,
        `  const tokens = themeTokens();

`,
      ],
      [
        `const reactCss = () =>
  rendererFiles([".css"]).filter(
    (file) =>
      file !== THEME_FILE && file !== "src/renderer/styles/glass-bypass.css",
  );`,
        `const reactCss = () =>
  rendererFiles([".css"]).filter((file) => file !== THEME_FILE);`,
      ],
    ],
  });

  edit({
    id: "D-REN-40/41/42/43",
    file: "tests/setup/electron-mocks.ts",
    changes: [
      [
        `export type MockWindow = {
  id: number;
  webContents: {
    send: ReturnType<typeof vi.fn>;
    executeJavaScript: ReturnType<typeof vi.fn>;
    reloadIgnoringCache: ReturnType<typeof vi.fn>;
  };
  isDestroyed: ReturnType<typeof vi.fn>;
  isVisible: ReturnType<typeof vi.fn>;
  hide: ReturnType<typeof vi.fn>;
  show: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  getBounds: ReturnType<typeof vi.fn>;
  setResizable: ReturnType<typeof vi.fn>;
};

`,
        "",
      ],
      [
        `const createMockWindow = (): MockWindow => ({
  id: Math.floor(Math.random() * 10000),
  webContents: {
    send: vi.fn(),
    executeJavaScript: vi.fn(() => Promise.resolve()),
    reloadIgnoringCache: vi.fn(),
  },
  isDestroyed: vi.fn(() => false),
  isVisible: vi.fn(() => true),
  hide: vi.fn(),
  show: vi.fn(),
  close: vi.fn(),
  getBounds: vi.fn(() => ({ x: 0, y: 0, width: 800, height: 600 })),
  setResizable: vi.fn(),
});

`,
        "",
      ],
      [`  const mockWindows: MockWindow[] = [];\n`, ""],
      [
        `  const BrowserWindowMock = Object.assign(
    vi.fn(function BrowserWindow(): object {
      const win = createMockWindow();
      mockWindows.push(win);
      return win;
    }),
    {
      getAllWindows: vi.fn((): unknown[] => mockWindows),
      fromId: vi.fn(
        (id: number) => mockWindows.find((win) => win.id === id) ?? null,
      ),
      getFocusedWindow: vi.fn(() => mockWindows[0] ?? null),
    },
  );`,
        `  const BrowserWindowMock = Object.assign(
    vi.fn(function BrowserWindow(): object {
      return {};
    }),
    {
      getAllWindows: vi.fn((): unknown[] => []),
      fromId: vi.fn((_id: number) => null),
      getFocusedWindow: vi.fn(() => null),
    },
  );`,
      ],
      [
        `    dialog: {
      showErrorBox: vi.fn(),
      showMessageBox: vi.fn(() => Promise.resolve({})),
      showOpenDialog: vi.fn(() => Promise.resolve({})),
    },
    nativeTheme: {
      shouldUseDarkColors: false,
      on: vi.fn(),
    },
    Menu: {
      buildFromTemplate: vi.fn(() => ({ popup: vi.fn(), closePopup: vi.fn() })),
      setApplicationMenu: vi.fn(),
    },
`,
        "",
      ],
      [
        `  return {\n    mockWindows,\n    mockStoreInstances,`,
        `  return {\n    mockStoreInstances,`,
      ],
      [
        `export const {\n  mockWindows,\n  mockStoreInstances,`,
        `export const {\n  mockStoreInstances,`,
      ],
    ],
  });

  edit({
    id: "D-REN-43",
    file: "tests/setup/vitest.setup.ts",
    changes: [
      [
        `import { mockStoreInstances, mockWindows } from "./electron-mocks";`,
        `import { mockStoreInstances } from "./electron-mocks";`,
      ],
      [`  mockWindows.splice(0, mockWindows.length);\n`, ""],
    ],
  });

  edit({
    id: "D-REN-44",
    file: "tests/support/fake-electron-window.ts",
    changes: [
      [
        `  const [file, options] = win.loadFile.mock.calls[0] ?? [];
  const address =
    typeof file === "string" ? file : win.loadURL.mock.calls[0]?.[0];
  return (
    options?.query?.view ??
    (typeof address === "string"
      ? address.match(/\\/([^/]+)\\/index\\.html$/)?.[1]
      : undefined)
  );`,
        `  const [file] = win.loadFile.mock.calls[0] ?? [];
  const address =
    typeof file === "string" ? file : win.loadURL.mock.calls[0]?.[0];
  return typeof address === "string"
    ? address.match(/\\/([^/]+)\\/index\\.html$/)?.[1]
    : undefined;`,
      ],
      [
        `    loadFile: vi.fn((_file: string, _options?: { query?: { view?: string } }) =>
      Promise.resolve(),
    ),`,
        `    loadFile: vi.fn((_file: string) => Promise.resolve()),`,
      ],
    ],
  });

  edit({
    id: "D-REN-45/46",
    file: "tests/support/fake-relay.ts",
    changes: [
      [`  headers: Record<string, string | string[] | undefined>;\n`, ""],
      [`  latest: () => SonioxConnection;\n`, ""],
      [
        `    latest: () => {
      const connection = relay.connections.at(-1);
      if (!connection) throw new Error("No connection to the fake Soniox yet");
      return connection;
    },
`,
        "",
      ],
      [`      headers: request.headers,\n`, ""],
    ],
  });
};
