const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { deleteFile, edit, replaceFile, finish } = require("./lib/edit");

const root = path.join(__dirname, "..", "..");

const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));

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
        "src",
        "tests",
        "whisper_web",
        "scripts",
        ":!whisper_web/node_modules",
        ":!scripts/codemods",
        ...exclude.map((file) => `:!${file}`),
      ],
      { cwd: root, encoding: "utf8" },
    ).trim();
  } catch (err) {
    if (err.status === 1) return "";
    throw err;
  }
}

const fakeRelay = "tests/support/fake-relay.ts";
const fakeSoniox = "tests/support/fake-soniox.ts";
const relayUsers = [
  "tests/support/listen-setup.ts",
  "tests/unit/listen/listen-ipc.test.ts",
  "tests/integration/listen/listen-session.test.ts",
  "tests/integration/listen/crash-recovery.test.ts",
];
const renames = [
  [/fake-relay/g, "fake-soniox"],
  [/\bstartFakeRelay\b/g, "startFakeSoniox"],
  [/\bFakeRelay\b/g, "FakeSoniox"],
  [/\bcloseRelay\b/g, "closeSoniox"],
  [/\brelay\b/g, "soniox"],
];
const renamed = (text) =>
  renames.reduce((acc, [from, to]) => acc.replace(from, to), text);

if (exists(fakeRelay)) {
  replaceFile({
    file: fakeSoniox,
    id: "fake-soniox",
    text: renamed(read(fakeRelay)),
  });
  deleteFile({ file: fakeRelay, id: "fake-soniox" });
}
for (const file of relayUsers) {
  replaceFile({ file, id: "fake-soniox", text: renamed(read(file)) });
}
for (const file of ["CLAUDE.md", "README.md"]) {
  edit({
    file,
    id: "fake-soniox docs",
    changes: [["against a fake relay", "against a fake Soniox server"]],
  });
}

const replacedByAudioStreams = [
  "src/main/listen/stt/stt-service.ts",
  "tests/unit/listen/stt-service.test.ts",
];
const callers = gitGrep({
  pattern:
    "stt/stt-service|\\bsttService\\b|\\bcreateSttService\\b|\\bSttService\\b|\\bSttQuotaExceededError\\b|\\binitializeSttSessions\\b|\\bstartMacOSAudioCapture\\b|\\bstopMacOSAudioCapture\\b|\\bcloseSessions\\b|\\bfake-relay\\b|\\bstartFakeRelay\\b",
  exclude: replacedByAudioStreams,
});
if (callers) {
  process.stderr.write(`Still referenced, nothing deleted:\n${callers}\n`);
  process.exit(1);
}
for (const file of replacedByAudioStreams)
  deleteFile({ file, id: "delete stt-service" });

finish();
