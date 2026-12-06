/* oxlint-disable */
// Remaining file, folder and type renames of the desktop architecture review (rows R08, R12,
// R13, R14, R19, R20, R21, R22, R26, R29, R30, R33, R34, R35). Rerunnable: a second run prints
// "already applied". Never renames a wire value, stored key, channel name, vite input key or
// e2e key. R08's Speaker reshape, R10 and R35's payload enums are type changes, not renames:
// they are hand edits after this script's output.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "..");
const abs = (file) => path.join(root, file);

// ---- file set -------------------------------------------------------------
const tracked = execFileSync("git", ["ls-files"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 1 << 28,
})
  .split("\n")
  .filter(Boolean)
  .filter((file) => fs.existsSync(abs(file)));

const skip =
  /^(\.scratch|\.audit|node_modules|scripts\/codemods|tests\/fixtures\/db|whisper_web\/node_modules)\/|pnpm-lock|CHANGELOG|\.(png|jpg|snap|svg|ico|icns|woff2?)$|SystemAudioDump$/;
const codeExt = /\.(ts|tsx|js|mjs|cjs|mts)$/;
const docExt = /\.(md|yml|yaml|json|html|mdc)$/;
const files = new Map();
for (const file of tracked) {
  if (skip.test(file)) continue;
  if (!codeExt.test(file) && !docExt.test(file)) continue;
  files.set(file, fs.readFileSync(abs(file), "utf8"));
}
const original = new Map(files);
const actions = [];
const note = (text) => actions.push(text);

// ---- helpers --------------------------------------------------------------
const noExt = (p) => p.replace(/\.(tsx?|jsx?|mjs|cjs|mts)$/, "");
function resolveSpec({ spec, from }) {
  let base;
  if (spec.startsWith("@/tests/")) base = spec.slice(2);
  else if (spec.startsWith("@/scripts/")) base = spec.slice(2);
  else if (spec.startsWith("@/")) base = "src/" + spec.slice(2);
  else if (spec.startsWith("."))
    base = path.posix.normalize(
      path.posix.join(path.posix.dirname(from), spec),
    );
  else return null;
  return base;
}
function makeSpec({ original: spec, from, target }) {
  if (spec.startsWith("@/")) {
    if (target.startsWith("tests/") || target.startsWith("scripts/"))
      return "@/" + target;
    return "@/" + target.replace(/^src\//, "");
  }
  const rel = path.posix.relative(path.posix.dirname(from), target);
  if (rel.startsWith("..")) {
    if (target.startsWith("tests/") || target.startsWith("scripts/"))
      return "@/" + target;
    return "@/" + target.replace(/^src\//, "");
  }
  return rel.startsWith(".") ? rel : "./" + rel;
}
const hasWord = (text, word) => new RegExp(`\\b${word}\\b`).test(text);
const importRe = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+(["'])([^"']+)\3;?/g;

// ---- stage A: move exports between modules --------------------------------
function moveBlock({ from, to, start, end, names, header = "" }) {
  const src = files.get(from);
  if (src === undefined || !src.includes(start)) {
    return note(`already applied: ${names.join(", ")} live in ${to}`);
  }
  const s = src.indexOf(start);
  const e = src.indexOf(end, s) + end.length;
  const block = src.slice(s, e);
  files.set(from, src.slice(0, s) + src.slice(e).replace(/^\n+/, "\n"));
  files.set(to, header + block + "\n");
  note(`moved ${names.join(", ")} from ${from} to ${to}`);
  // rewrite importers
  const fromMod = noExt(from);
  for (const [file, text] of files) {
    if (file === from || file === to) continue;
    const next = text.replace(importRe, (whole, typeKw, list, q, spec) => {
      if (resolveSpec({ spec, from: file }) !== fromMod) return whole;
      const items = list
        .split(",")
        .map((i) => i.trim())
        .filter(Boolean);
      const base = (i) => i.replace(/^type\s+/, "").split(/\s+as\s+/)[0];
      const moved = items.filter((i) => names.includes(base(i)));
      if (moved.length === 0) return whole;
      const kept = items.filter((i) => !names.includes(base(i)));
      const mk = (list2, spec2) =>
        `import ${typeKw ?? ""}{ ${list2.join(", ")} } from ${q}${spec2}${q};`;
      const newSpec = makeSpec({
        original: spec,
        from: file,
        target: noExt(to),
      });
      return [kept.length ? mk(kept, spec) : null, mk(moved, newSpec)]
        .filter(Boolean)
        .join("\n");
    });
    if (next !== text) files.set(file, next);
  }
  // the source module still uses what it gave away
  const rest = files.get(from);
  const used = names.filter((n) => hasWord(rest, n));
  if (used.length) {
    const all = [...rest.matchAll(/^import[\s\S]*?from\s+["'][^"']+";$/gm)];
    const last = all[all.length - 1];
    const at = last ? last.index + last[0].length : 0;
    const spec = from.startsWith("src/")
      ? "@/" + noExt(to).replace(/^src\//, "")
      : makeSpec({ original: "./", from, target: noExt(to) });
    const isType = (n) => /^[A-Z][a-z]/.test(n) && !/^[A-Z_]+$/.test(n);
    const line = used.every(isType)
      ? `\nimport type { ${used.join(", ")} } from "${spec}";`
      : `\nimport { ${used
          .map((n) => (isType(n) ? `type ${n}` : n))
          .join(", ")} } from "${spec}";`;
    files.set(from, rest.slice(0, at) + line + rest.slice(at));
  }
}

moveBlock({
  from: "src/main/listen/stt/lease-client.ts",
  to: "src/shared/audio-stream.ts",
  start: 'export type AudioStream = "me" | "them";',
  end: 'export const audioStreams: readonly AudioStream[] = ["me", "them"];',
  names: ["AudioStream", "audioStreams"],
});
moveBlock({
  from: "src/main/window/window-catalog.ts",
  to: "src/shared/window-name.ts",
  start: "export const WINDOW_NAMES = [",
  end: "  WINDOW_NAMES.some((known) => known === name);",
  names: [
    "WINDOW_NAMES",
    "WindowName",
    "FeatureWindowName",
    "FEATURE_WINDOW_NAMES",
    "isWindowName",
  ],
});

// ---- stage B: exact text edits --------------------------------------------
function edit({ file, id, from, to, all = false }) {
  const text = files.get(file);
  if (text === undefined) return note(`already applied: ${id} (${file} gone)`);
  if (!text.includes(from)) return note(`already applied: ${id}`);
  files.set(
    file,
    all ? text.split(from).join(to) : text.replace(from, () => to),
  );
  note(`${id}`);
}
// R13: the service method; the audio:is-session-active channel and window.api name stay.
for (const file of [
  "src/main/listen/listen-service.ts",
  "src/main/listen/listen-ipc.ts",
  "tests/integration/listen/crash-recovery.test.ts",
  "tests/integration/listen/listen-session.test.ts",
]) {
  const text = files.get(file);
  if (text === undefined) continue;
  const next = text
    .replace(/\bisSessionActive\(\): boolean/g, "isListening(): boolean")
    .replace(/listenService\.isSessionActive\(/g, "listenService.isListening(")
    .replace(/"isSessionActive"/g, '"isListening"');
  if (next !== text) {
    files.set(file, next);
    note(`R13 isSessionActive -> isListening in ${file}`);
  }
}

// R29: the config type is TuningConfig.
for (const file of ["src/main/config/config.ts"]) {
  const text = files.get(file);
  if (text === undefined) continue;
  const next = text
    .replace(/\bSettingsSchema\b/g, "TuningConfigSchema")
    .replace(/\bSettings\b/g, "TuningConfig");
  if (next !== text) {
    files.set(file, next);
    note(`R29 Settings -> TuningConfig in ${file}`);
  }
}

edit({
  file: "src/main/listen/summary/summary-service.ts",
  id: "R29 insights-service uses TuningConfig",
  from: 'import type { Settings } from "@/main/config/config";',
  to: 'import type { TuningConfig } from "@/main/config/config";',
});
edit({
  file: "src/main/listen/summary/summary-service.ts",
  id: "R29 insights-service trigger type",
  from: "Pick<Settings,",
  to: "Pick<TuningConfig,",
});

// Leftover path mentions the import rewrite cannot see.
for (const file of [
  "scripts/generate-preload.js",
  "tests/unit/ipc/typed-ipc.test.ts",
  "tests/unit/preload/channel-api-generated.test.ts",
])
  edit({
    file,
    id: `${file} names ipc-channels.ts`,
    from: "src/shared/ipc.ts",
    to: "src/shared/ipc-channels.ts",
    all: true,
  });
edit({
  file: "tests/unit/whisper-app/whisper-app-contracts.test.ts",
  id: "contracts test title",
  from: '"summary-service analysis sends',
  to: '"insights-service analysis sends',
});
edit({
  file: "src/main/CLAUDE.md",
  id: "src/main/CLAUDE.md updates folder",
  from: "(`auto-update.ts`, `auto-update-ipc.ts`)",
  to: "(`updates/auto-update.ts`, `updates/auto-update-ipc.ts`)",
});

edit({
  file: "src/renderer/CLAUDE.md",
  id: "src/renderer/CLAUDE.md names window-name.ts",
  from: "and its entry in `src/main/window/window-catalog.ts`;",
  to: "its entry in `src/main/window/window-catalog.ts` and its name in `src/shared/window-name.ts`;",
});

// R12: the tests' insights service variable is `insights`, not `summary`.
for (const file of [
  "tests/unit/listen/summary-service.smart-trigger.test.ts",
  "tests/unit/whisper-app/whisper-app-contracts.test.ts",
]) {
  const text = files.get(file);
  if (text === undefined) continue;
  const next = text
    .replace(/(?<![\w.])summary(?=\.\w+\()/g, "insights")
    .replace(/\blet summary: /g, "let insights: ")
    .replace(/(?<![\w.])summary(?= = create\w+Service\()/g, "insights")
    .replace(/\breturn summary;/g, "return insights;")
    .replace(/\{ summary, windows \}/g, "{ insights, windows }")
    .replace(/\bbuildSummary\b/g, "buildInsights");
  if (next !== text) {
    files.set(file, next);
    note(`R12 test variable summary -> insights in ${file}`);
  }
}

// R34: split header-state.test.ts by the module each describe covers.
(function splitHeaderTest() {
  const file = "tests/unit/renderer/header-state.test.ts";
  const text = files.get(file);
  if (text === undefined || !text.includes('describe("listenStatusOf"'))
    return note("already applied: R34 header-state tests split");
  const lines = text.split("\n");
  const firstDescribe = lines.findIndex((l) => l.startsWith("describe("));
  const helpers = lines.slice(
    lines.findIndex((l) => l.startsWith("const userState")),
    firstDescribe,
  );
  const blocks = [];
  for (let i = firstDescribe; i < lines.length; i++) {
    if (!lines[i].startsWith("describe(")) continue;
    let j = i;
    while (lines[j] !== "});") j++;
    blocks.push({ title: lines[i], body: lines.slice(i, j + 1).join("\n") });
    i = j;
  }
  const target = (title) =>
    /headerKindFor|HEADER_WINDOW_SIZES/.test(title)
      ? "header-state"
      : /permission setup/.test(title)
        ? "permission-state"
        : "main-header-state";
  const imports = [
    ["vitest", ["describe", "expect", "test"], false],
    ["@/shared/ipc-types", ["SystemPermissions", "UserState"], true],
    [
      "@/renderer/header/header-state",
      ["HEADER_WINDOW_SIZES", "headerKindFor"],
      false,
    ],
    [
      "@/renderer/header/main-header-state",
      [
        "countdownText",
        "listenButtonText",
        "listenStatusOf",
        "planLabel",
        "planPricingUrl",
        "planTooltip",
      ],
      false,
    ],
    [
      "@/renderer/header/permission-state",
      ["allGranted", "primaryButton"],
      false,
    ],
    ["@/shared/plan", ["PLAN_LABELS", "planOf"], false],
    ["@/tests/support/made-up-plan", ["madeUpPlan", "madeUpProfile"], false],
  ];
  for (const name of [
    "header-state",
    "main-header-state",
    "permission-state",
  ]) {
    const body = blocks
      .filter((b) => target(b.title) === name)
      .map((b) => b.body);
    const used = (w) => body.some((b) => hasWord(b, w));
    const helperText = [];
    let chunk = [];
    for (const l of helpers) {
      chunk.push(l);
      if (l === "});" || l === "};") {
        const c = chunk.join("\n").trim();
        chunk = [];
        const id = c.match(/^const (\w+)/)?.[1];
        if (id && used(id)) helperText.push(c);
      }
    }
    const rest = [...body, ...helperText].join("\n");
    const head = imports
      .map(([mod, names, isType]) => {
        const use = names.filter((n) => hasWord(rest, n));
        return use.length
          ? `import ${isType ? "type " : ""}{ ${use.join(", ")} } from "${mod}";`
          : null;
      })
      .filter(Boolean)
      .join("\n");
    files.set(
      `tests/unit/renderer/${name}.test.ts`,
      `${head}\n\n${helperText.join("\n\n")}${helperText.length ? "\n\n" : ""}${body.join("\n\n")}\n`,
    );
  }
  note("R34 split header-state.test.ts into three files");
})();

// ---- stage C: symbol renames ----------------------------------------------
const symbols = [
  // R12 (config key smartTrigger stays; channel listen:insights already exists)
  [/\bcreateSummaryService\b/g, "createInsightsService"],
  [/\bSummaryServiceDependencies\b/g, "InsightsServiceDependencies"],
  [/\bSummaryService\b/g, "InsightsService"],
  [/\bsummaryService\b/g, "insightsService"],
  // R19 (type only; WhisperAPP profile ids stay)
  [/\bProfilePreset\b/g, "AnalysisProfile"],
  // R20
  [/\bexpandInsightRequest\b/g, "intentFromText"],
  // R21
  [/\btoggleAskButton\b/g, "toggleAskWindow"],
  [/\bsendMessageManual\b/g, "askFromAskWindow"],
  [/\bsendMessage\b/g, "askFromSummary"],
  // R14
  [/\bSttView\b/g, "TranscriptView"],
  // R22 (the components of the renamed header files)
  [/\bMainHeader\b/g, "ControlBar"],
  [/\bAuthHeader\b/g, "SignInBar"],
  [/\bPermissionSetup\b/g, "Onboarding"],
  // R29
  [/\bsettingsFromUserConfig\b/g, "tuningConfigFromUserConfig"],
];
for (const [file, text] of files) {
  if (!/\.(ts|tsx|js|mjs|md)$/.test(file) || file.startsWith("whisper_web/"))
    continue;
  let next = text;
  for (const [re, to] of symbols) next = next.replace(re, to);
  if (next !== text) files.set(file, next);
}

// ---- stage D: file moves ---------------------------------------------------
const moves = [
  ["src/main/ask/ask-routing.ts", "src/main/ask/ask-prompt.ts"],
  [
    "src/main/listen/summary/summary-service.ts",
    "src/main/listen/summary/insights-service.ts",
  ],
  [
    "tests/unit/listen/summary-service.smart-trigger.test.ts",
    "tests/unit/listen/insights-service.smart-trigger.test.ts",
  ],
  ["src/main/auto-update.ts", "src/main/updates/auto-update.ts"],
  ["src/main/auto-update-ipc.ts", "src/main/updates/auto-update-ipc.ts"],
  [
    "tests/unit/main/auto-update.test.ts",
    "tests/unit/updates/auto-update.test.ts",
  ],
  [
    "tests/unit/main/auto-update-ipc.test.ts",
    "tests/unit/updates/auto-update-ipc.test.ts",
  ],
  ["src/shared/ipc.ts", "src/shared/ipc-channels.ts"],
  [
    "src/renderer/header/main-header.tsx",
    "src/renderer/header/control-bar.tsx",
  ],
  [
    "src/renderer/header/auth-header.tsx",
    "src/renderer/header/sign-in-bar.tsx",
  ],
  [
    "src/renderer/header/permission-setup.tsx",
    "src/renderer/header/onboarding.tsx",
  ],
  [
    "tests/unit/common/preload-arguments.test.ts",
    "tests/unit/shared/preload-arguments.test.ts",
  ],
  [
    "src/renderer/listen/stt-view.tsx",
    "src/renderer/listen/transcript-view.tsx",
  ],
];
const live = moves.filter(([from]) => files.has(from));
const moveMap = new Map(live.map(([f, t]) => [noExt(f), noExt(t)]));
const newPathOf = (file) => live.find(([f]) => f === file)?.[1] ?? file;

for (const [file, text] of [...files]) {
  if (!codeExt.test(file)) continue;
  const newFile = newPathOf(file);
  const next = text.replace(
    /(["'`])((?:@\/|\.{1,2}\/)[^"'`\s]+?)(\.(?:js|ts|tsx|mjs))?\1/g,
    (whole, q, spec, ext = "") => {
      const target = resolveSpec({ spec, from: file });
      if (target === null) return whole;
      const moved = moveMap.get(target) ?? target;
      if (moved === target && newFile === file) return whole;
      return (
        q + makeSpec({ original: spec, from: newFile, target: moved }) + ext + q
      );
    },
  );
  if (next !== text) files.set(file, next);
}
for (const [from, to] of live) {
  files.set(to, files.get(from));
  files.delete(from);
  note(`moved ${from} -> ${to}`);
}

// ---- stage E: docs --------------------------------------------------------
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
for (const [file, text] of files) {
  if (!/\.md$/.test(file) || file.startsWith("whisper_web/")) continue;
  let next = text;
  for (const [from, to] of moves) {
    next = next.split(from).join(to);
    const fb = path.posix.basename(from);
    const tb = path.posix.basename(to);
    if (fb !== tb) {
      next = next.replace(
        new RegExp(`(?<![\\w./-])${escape(fb)}(?![\\w-])`, "g"),
        tb,
      );
      // A base name without its extension is rewritten only when it is hyphenated (so it is
      // not a common word like `ipc`) and not followed by `/` (then it names a folder).
      if (noExt(fb).includes("-"))
        next = next.replace(
          new RegExp(`(?<![\\w./-])${escape(noExt(fb))}(?![\\w/-])`, "g"),
          noExt(tb),
        );
    }
  }
  if (next !== text) files.set(file, next);
}

// ---- write ----------------------------------------------------------------
const changed = [];
for (const [from, to] of live) {
  fs.mkdirSync(path.dirname(abs(to)), { recursive: true });
  execFileSync("git", ["mv", from, to], { cwd: root });
}
for (const [file, text] of files) {
  if (original.get(file) === text) continue;
  fs.mkdirSync(path.dirname(abs(file)), { recursive: true });
  fs.writeFileSync(abs(file), text);
  changed.push(file);
}
// the git mv above moved old files; remove emptied originals of in-place edits is not needed
const formatable = changed.filter((f) => codeExt.test(f) || /\.md$/.test(f));
if (formatable.length)
  execFileSync(path.join(root, "node_modules", ".bin", "oxfmt"), formatable, {
    cwd: root,
    stdio: "inherit",
  });

const didSomething = actions.some((a) => !a.startsWith("already applied"));
for (const a of actions) console.log(a);
console.log(
  didSomething ? `done: ${changed.length} files written` : "already applied",
);
