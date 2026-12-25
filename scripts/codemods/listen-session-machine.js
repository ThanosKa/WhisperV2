const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { dropLines, finish } = require("./lib/edit");

const root = path.join(__dirname, "..", "..");

const ACTIONS = {
  Listen: "start",
  Stop: "pause",
  Resume: "resume",
  Done: "finish",
};

const CALL = /\.handleListenRequest\("(Listen|Stop|Resume|Done)"\)/g;

function gitGrep(pattern) {
  try {
    return execFileSync(
      "git",
      [
        "grep",
        "-l",
        "--untracked",
        "-E",
        pattern,
        "--",
        "src",
        "tests",
        "e2e",
        "whisper_web",
        "docs",
        ":!whisper_web/node_modules",
        ":!scripts/codemods",
      ],
      { cwd: root, encoding: "utf8" },
    )
      .trim()
      .split("\n")
      .filter(Boolean);
  } catch (err) {
    if (err.status === 1) return [];
    throw err;
  }
}

dropLines({
  id: "J-unknown-button-text",
  file: "tests/integration/listen/listen-session.test.ts",
  start: 'test("an unknown button text is rejected and reported to the header"',
  end: "  });",
});

const renamed = [];
for (const file of gitGrep("handleListenRequest")) {
  const full = path.join(root, file);
  const text = fs.readFileSync(full, "utf8");
  const next = text.replace(
    CALL,
    (_, button) => `.act({ action: "${ACTIONS[button]}" })`,
  );
  if (next !== text) {
    fs.writeFileSync(full, next);
    renamed.push(file);
  }
}
if (renamed.length > 0)
  execFileSync(path.join(root, "node_modules", ".bin", "oxfmt"), renamed, {
    cwd: root,
    stdio: "inherit",
  });
process.stdout.write(
  `handleListenRequest callers moved: ${renamed.length} files\n`,
);

const left = gitGrep("handleListenRequest");
if (left.length > 0)
  throw new Error(`handleListenRequest is still used in: ${left.join(", ")}`);

finish();
