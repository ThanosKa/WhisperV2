const { edit } = require("../lib/edit");

module.exports = function deleteDeadRendererCode() {
  edit({
    id: "D-REN-20/21/22",
    file: "src/renderer/ask/ask-state.ts",
    changes: [
      [
        `const BASE_DELAY_MS = 1;

export function typewriterDelay({ wordIndex }: { wordIndex: number }): number {
  return BASE_DELAY_MS * Math.exp(-wordIndex / 30);
}

`,
        "",
      ],
      [
        `export function shownAnswers({
  state,
}: {
  state: AskView;
}): { id: number; text: string; done: boolean }[] {
  return state.thread.flatMap((item) =>
    item.kind === "answer"
      ? [{ id: item.id, text: item.text.slice(0, item.shown), done: item.done }]
      : [],
  );
}

`,
        "",
      ],
      [
        `
export function answerCitations({
  state,
}: {
  state: AskView;
}): { id: number; sources: Citation[] | null; links: Citation[] | null }[] {
  return state.thread.flatMap((item) =>
    item.kind === "answer"
      ? [{ id: item.id, sources: item.sources, links: item.citationLinks }]
      : [],
  );
}
`,
        "",
      ],
      [`  wordCount: number;\n`, ""],
      [`  typing: false,\n  wordCount: 0,\n`, `  typing: false,\n`],
      [
        `      hasTypedAnswer: true,
      wordCount: 0,
`,
        `      hasTypedAnswer: true,
`,
      ],
      [
        `      ? {
          ...withActiveAnswer({
            state,
            change: (typed) => ({ ...typed, shown: end }),
          }),
          wordCount: state.wordCount + 1,
        }
      : state;`,
        `      ? withActiveAnswer({
          state,
          change: (typed) => ({ ...typed, shown: end }),
        })
      : state;`,
      ],
    ],
  });

  edit({
    id: "D-REN-22",
    file: "src/renderer/ask/ask.tsx",
    changes: [
      [`  typewriterDelay,\n`, ""],
      [
        `      typewriterDelay({ wordIndex: state.wordCount }),\n`,
        `      0,\n`,
      ],
    ],
  });

  edit({
    id: "D-REN-23/24/25",
    file: "src/renderer/header/permission-state.ts",
    changes: [
      [
        `import type {
  MediaAccessStatus,
  PermissionResult,
  SystemPermissions,
} from "@/shared/ipc-types";`,
        `import type { SystemPermissions } from "@/shared/ipc-types";`,
      ],
      [
        `export type PrimaryAction =
  | "next"
  | "login"
  | "continue"
  | "back-to-permissions";`,
        `export type PrimaryAction = "next" | "login" | "continue";`,
      ],
      [
        `      return allGranted
        ? { label: "Continue", disabled: false, action: "continue" }
        : { label: "Continue", disabled: true, action: "back-to-permissions" };`,
        `      return { label: "Continue", disabled: !allGranted, action: "continue" };`,
      ],
      [
        `
export function needsRequest({
  status,
}: {
  status: MediaAccessStatus;
}): boolean {
  return status !== "granted";
}

export function microphoneGranted({
  result,
}: {
  result: PermissionResult;
}): boolean {
  return result.success;
}
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-REN-23/24/25",
    file: "src/renderer/header/permission-setup.tsx",
    changes: [
      [`  microphoneGranted,\n  needsRequest,\n`, ""],
      [
        `      if (!needsRequest({ status: permissions.microphone })) return;\n`,
        "",
      ],
      [`      if (microphoneGranted({ result }))`, `      if (result.success)`],
      [
        `      if (needsRequest({ status: permissions.screen }))
        await window.api.permissions.openSystemPreferences({
          pane: "screen-recording",
        });`,
        `      await window.api.permissions.openSystemPreferences({
        pane: "screen-recording",
      });`,
      ],
      [
        `      case "back-to-permissions":
        return setStep("permissions");
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-REN-26",
    file: "src/renderer/settings/settings-state.ts",
    changes: [
      [
        `  const keys = processed.includes("↕")
    ? [...processed.replace("↕", "").split("+"), "↕"]
    : processed.split("+");
  return keys.map((key) => KEY_SYMBOLS[key] ?? key);`,
        `  return processed.split("+").map((key) => KEY_SYMBOLS[key] ?? key);`,
      ],
    ],
  });

  edit({
    id: "D-REN-27/28/29",
    file: "src/renderer/shared/markdown/markdown.tsx",
    changes: [
      [`        <span className="code-lang" />\n`, ""],
      [
        `      className={isCitation ? className : "ai-link"}`,
        `      className={isCitation ? className : undefined}`,
      ],
      [
        `  th: ({ children }) => <th>{children}</th>,
  td: ({ children }) => <td>{children}</td>,
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-REN-27",
    file: "src/renderer/ask/ask.css",
    changes: [
      [
        `.response-container .code-bar {
  display: flex;
  justify-content: space-between;`,
        `.response-container .code-bar {
  display: flex;
  justify-content: flex-end;`,
      ],
      [
        `.response-container .code-lang {
  color: var(--white-a80);
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  flex: 1;
}

`,
        "",
      ],
    ],
  });
};
