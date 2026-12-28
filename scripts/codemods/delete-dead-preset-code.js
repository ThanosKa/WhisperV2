const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "..");
const dead = [
  "src/main/llm/preset-profiles.ts",
  "src/main/settings/settings-service.ts",
  "src/main/settings/settings-repository.ts",
  "tests/unit/settings/settings-service.test.ts",
];
const pattern =
  "llm/preset-profiles|\\bprofilePresetOf\\b|\\bfindUserPresetByTitle\\b|preset\\.getById|presets\\.getById|settings\\.getPresets|settingsService\\.getPresets|\\bPresetRowSchema\\b|settings/settings-service|settings/settings-repository|\\bcreateSettingsService\\b|\\bcreateSettingsRepository\\b|\\bSettingsService\\b|repositories\\.settings\\b";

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
        ...dead.map((file) => `:!${file}`),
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

for (const file of dead.filter((file) =>
  fs.existsSync(path.join(root, file)),
)) {
  fs.rmSync(path.join(root, file));
  process.stdout.write(`deleted ${file}\n`);
}
