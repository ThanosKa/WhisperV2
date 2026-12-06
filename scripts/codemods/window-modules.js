const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { deleteFile, replaceFile, finish } = require("./lib/edit");

const root = path.join(__dirname, "..", "..");

const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));

const moves = [
  [
    "src/main/window/smooth-movement-manager.ts",
    "src/main/window/window-animator.ts",
  ],
  [
    "src/main/window/window-layout-manager.ts",
    "src/main/window/window-layout.ts",
  ],
];
const renames = [
  [/smooth-movement-manager/g, "window-animator"],
  [/window-layout-manager/g, "window-layout"],
  [/\bSmoothMovementManager\b/g, "WindowAnimator"],
  [/\bnewMovementManager\b/g, "newAnimator"],
  [/\bmovementManager\b/g, "animator"],
  [/\bsetupIpcHandlers\b/g, "watchDisplays"],
  [/\bopenLoginPage\b/g, "openPersonalizePage"],
];
const pattern = renames
  .map(([from]) => from.source.replaceAll("\\b", ""))
  .join("|");
const renamed = (text) =>
  renames.reduce((acc, [from, to]) => acc.replace(from, to), text);

function filesMentioning() {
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
        "electron.vite.config.mjs",
        "*.md",
        ":!.scratch",
        ":!*.snap",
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

for (const [from, to] of moves) {
  if (!exists(from)) continue;
  replaceFile({
    file: to,
    id: `move ${path.basename(from)}`,
    text: read(from),
  });
  deleteFile({ file: from, id: `move ${path.basename(from)}` });
}

for (const file of filesMentioning()) {
  replaceFile({ file, id: "rename window modules", text: renamed(read(file)) });
}

finish();
