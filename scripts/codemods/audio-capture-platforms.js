const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { edit, finish } = require("./lib/edit");

const root = path.join(__dirname, "..", "..");
const abs = (file) => path.join(root, file);

function gitGrep({ pattern, exclude }) {
  try {
    return execFileSync(
      "git",
      [
        "grep",
        "-n",
        "--untracked",
        "-E",
        pattern,
        "--",
        ".",
        ":!scripts/codemods",
        ":!.scratch",
        ":!whisper_web/node_modules",
        ...exclude.map((file) => `:!${file}`),
      ],
      { cwd: root, encoding: "utf8" },
    ).trim();
  } catch (err) {
    if (err.status === 1) return "";
    throw err;
  }
}

const oldDir = "src/renderer/listen/audioCore";
const newDir = "src/renderer/audio/vendor";
const capture = "src/renderer/audio/capture.ts";

const pathUsers = [
  "src/renderer/audio/echo-cancellation.ts",
  ".oxlintrc.json",
  ".oxfmtrc.json",
  "src/renderer/CLAUDE.md",
];
const strayPath = gitGrep({
  pattern: "listen/audioCore",
  exclude: [...pathUsers, `${oldDir}/*`],
});
const strayRetry = gitGrep({ pattern: "already_running", exclude: [capture] });
if (strayPath || strayRetry) {
  process.stderr.write(
    `Still referenced, nothing changed:\n${strayPath}\n${strayRetry}\n`,
  );
  process.exit(1);
}

fs.mkdirSync(abs(newDir), { recursive: true });
for (const name of ["aec.js", "aec.d.ts"]) {
  const from = `${oldDir}/${name}`;
  const to = `${newDir}/${name}`;
  if (fs.existsSync(abs(from))) {
    if (fs.existsSync(abs(to))) throw new Error(`${to} exists already`);
    fs.renameSync(abs(from), abs(to));
    process.stdout.write(`moved ${from} -> ${to}\n`);
  }
}
if (fs.existsSync(abs(oldDir)) && fs.readdirSync(abs(oldDir)).length === 0)
  fs.rmdirSync(abs(oldDir));

edit({
  file: "src/renderer/audio/echo-cancellation.ts",
  id: "aec import",
  changes: [
    ['from "@/renderer/listen/audioCore/aec.js"', 'from "./vendor/aec.js"'],
  ],
});
edit({
  file: ".oxfmtrc.json",
  id: "aec format ignore",
  changes: [[`"${oldDir}/aec.js"`, `"${newDir}/aec.js"`]],
});
edit({
  file: ".oxlintrc.json",
  id: "aec lint config",
  changes: [
    [`"${oldDir}/aec.js"`, `"${newDir}/aec.js"`],
    [`,\n        "${oldDir}/*.js"`, ""],
    [
      `,\n    "local/object-arguments": [\n      "error",\n      { "allow": ["int16PtrFromFloat32", "runAecSync"] }\n    ]`,
      "",
    ],
  ],
});
edit({
  file: "src/renderer/CLAUDE.md",
  id: "aec docs",
  changes: [["`listen/audioCore/aec.js`", "`audio/vendor/aec.js`"]],
});

edit({
  file: capture,
  id: "delete already_running retry",
  changes: [
    [
      `    log.warn({\n      message: "macOS system audio did not start",\n      context: { error: started.error },\n    });\n`,
      "",
    ],
    [`    if (started.error !== "already_running")\n`, ""],
    [
      `\n    await window.api.audio.stopMacosSystemAudio();\n    await new Promise((resolve) => setTimeout(resolve, 500));\n    const retried = await window.api.audio.startMacosSystemAudio();\n    if (!retried.success) throw new Error(\`Retry failed: \${retried.error}\`);\n`,
      "",
    ],
  ],
});
edit({
  file: capture,
  id: "delete Linux screen request",
  changes: [
    [
      `    held.displayStream = await media.getDisplayMedia({\n      video: { frameRate: 1, width: { ideal: 1920 }, height: { ideal: 1080 } },\n      audio: false,\n    });\n`,
      "",
    ],
    [`    log.info({ message: "Linux screen capture started" });\n`, ""],
  ],
});

finish();
