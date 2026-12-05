const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "..");
const legacy = [
  "src/main/db/sqlite-client.ts",
  "src/main/db/database-initializer.ts",
  "src/main/db/schema.ts",
];
const pattern =
  'db/sqlite-client|db/database-initializer|db/schema"|\\bsqliteClient\\b|\\bdatabaseInitializer\\b|\\bLATEST_SCHEMA\\b';

const callers = (() => {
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
        ":!whisper_web/node_modules",
        ...legacy.map((file) => `:!${file}`),
      ],
      { cwd: root, encoding: "utf8" },
    ).trim();
  } catch (err) {
    if (err.status === 1) return "";
    throw err;
  }
})();

if (callers) {
  process.stderr.write(`Still referenced, nothing deleted:\n${callers}\n`);
  process.exit(1);
}

for (const file of legacy.filter((file) =>
  fs.existsSync(path.join(root, file)),
)) {
  fs.rmSync(path.join(root, file));
  process.stdout.write(`deleted ${file}\n`);
}
