const { execFileSync } = require("child_process");
const { dropLines, finish } = require("./lib/edit");

const root = require("path").join(__dirname, "..", "..");
const baseline = "src/main/db/migrations/001-baseline.ts";
const dropMigration = "src/main/db/migrations/002-drop-dead-tables.ts";
const dead = ["provider_settings", "shortcuts", "permissions"];
const pattern = `provider_settings|(FROM|INTO|UPDATE|TABLE|JOIN)[[:space:]]+"?(shortcuts|permissions)([^[:alnum:]_]|$)`;

const callers = (() => {
  try {
    return execFileSync(
      "git",
      [
        "grep",
        "-n",
        "--untracked",
        "-i",
        "-E",
        pattern,
        "--",
        "src",
        "tests",
        "whisper_web",
        ":!whisper_web/node_modules",
        `:!${baseline}`,
        `:!${dropMigration}`,
        ":!tests/unit/db/database.test.ts",
        ":!tests/fixtures/db",
      ],
      { cwd: root, encoding: "utf8" },
    ).trim();
  } catch (err) {
    if (err.status === 1) return "";
    throw err;
  }
})();

if (callers) {
  process.stderr.write(`Still read or written, nothing removed:\n${callers}\n`);
  process.exit(1);
}

for (const table of dead) {
  dropLines({
    file: baseline,
    id: `baseline-${table}`,
    start: `  ${table}: {`,
    end: "  },",
  });
}

finish();
