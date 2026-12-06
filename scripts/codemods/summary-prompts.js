const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { deleteFile, replaceFile, finish } = require("./lib/edit");

const root = path.join(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function gitGrep({ pattern, exclude = [] }) {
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
        "docs",
        "*.md",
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

const filesOf = (grep) => [
  ...new Set(
    grep
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split(":")[0]),
  ),
];

const actionPills = "src/main/llm/action-pills.ts";

for (const file of filesOf(
  gitGrep({ pattern: "PILL_PREFIX", exclude: [actionPills] }),
)) {
  replaceFile({
    file,
    id: "PILL_PREFIX -> PREFIX",
    text: read(file)
      .replace(
        /import \{ PILL_PREFIX \} from "@\/main\/llm\/action-pills";/,
        'import { PREFIX } from "@/shared/summary-prompts";',
      )
      .replace(/\bPILL_PREFIX\b/g, "PREFIX"),
  });
}

const askRouting = "src/main/ask/ask-routing.ts";
const deadEmoji = [
  "📘",
  "💬",
  "💡",
  "📈",
  "🔄",
  "‼️",
  "🔍",
  "🔎",
  "❓ clarify",
  "📚",
  "🛠️",
  "💡 suggested",
];
const quoted = (literal) =>
  `normalized\\.(?:includes|startsWith)\\("${literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\)`;
let routing = read(askRouting);
for (const literal of deadEmoji) {
  const operand = new RegExp(
    `\\s*\\|\\|\\s*${quoted(literal)}|${quoted(literal)}\\s*\\|\\|\\s*`,
    "g",
  );
  const found = routing.match(operand)?.length ?? 0;
  if (found > 1)
    throw new Error(`${askRouting}: "${literal}" check found ${found} times`);
  routing = routing.replace(operand, "");
}
replaceFile({ file: askRouting, id: "drop dead emoji checks", text: routing });

const callers = gitGrep({
  pattern: "action-pills|PILL_PREFIX|definePill",
  exclude: [actionPills],
});
if (callers) {
  process.stderr.write(`Still referenced, nothing deleted:\n${callers}\n`);
  process.exit(1);
}
deleteFile({ file: actionPills, id: "delete action-pills" });

finish();
