const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { edit, deleteFile, finish } = require("./lib/edit");

const root = path.join(__dirname, "..", "..");

const oldModules = [
  "src/main/ask/ask-repository.ts",
  "src/main/listen/stt/stt-repository.ts",
  "src/main/listen/summary/summary-repository.ts",
  "src/main/listen/summary/insights-repository.ts",
];

const importPaths = [
  '"@/main/ask/ask-repository"',
  '"@/main/listen/stt/stt-repository"',
  '"@/main/listen/summary/summary-repository"',
  '"@/main/listen/summary/insights-repository"',
  '"./insights-repository"',
];

const calls = [
  [
    /repositories\.stt\s*\.getAllTranscriptsBySessionId\(([^()]*)\)/g,
    "repositories.conversations.of($1).transcripts()",
  ],
  [
    /repositories\.ask\s*\.getAllAiMessagesBySessionId\(([^()]*)\)/g,
    "repositories.conversations.of($1).askTurns()",
  ],
  [
    /repositories\.summary\s*\.getSummaryBySessionId\(([^()]*)\)/g,
    "repositories.conversations.of($1).summary()",
  ],
  [
    /repositories\.summary\s*\.getAllInsightsBySessionId\(([^()]*)\)/g,
    "repositories.conversations.of($1).insights()",
  ],
  [
    /repositories\.stt\s*\.addTranscript\(/g,
    "repositories.conversations.record.transcript(",
  ],
  [
    /repositories\.ask\s*\.addAiMessage\(/g,
    "repositories.conversations.record.askTurn(",
  ],
  [
    /await repositories\.summary\.saveSummary\(/g,
    "repositories.conversations.record.summary(",
  ],
  [
    /repositories\.summary\s*\.saveSummary\(/g,
    "repositories.conversations.record.summary(",
  ],
  [
    /repositories\.summary\s*\.saveInsight\(/g,
    "repositories.conversations.record.insights(",
  ],
  [
    /summaries: repositories\.summary,/g,
    "conversations: repositories.conversations,",
  ],
];

const skip = new Set(["src/main/webStack/desktop-data.ts", ...oldModules]);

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
        "whisper_web",
        ":!whisper_web/node_modules",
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

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

const importPattern = importPaths.map(escape).join("|");
for (const file of gitGrep(importPattern).filter((f) => !skip.has(f))) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const changes = importPaths
    .filter((from) => text.includes(`from ${from}`))
    .map((from) => [`from ${from}`, 'from "@/main/db/conversations"']);
  let next = text;
  for (const [from, to] of changes) next = next.split(from).join(to);
  if (next !== text) {
    edit({ file, id: "imports", changes: [[text, next]] });
  }
}

const filesUsingOldKeys =
  "repositories\\.(stt|ask|summary)([^A-Za-z]|$)|summaries: repositories\\.summary";
for (const file of gitGrep(filesUsingOldKeys).filter((f) => !skip.has(f))) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const next = calls.reduce((acc, [re, to]) => acc.replace(re, to), text);
  if (next !== text) edit({ file, id: "calls", changes: [[text, next]] });
}

const stillUsed = gitGrep(
  `/(ask|stt|summary|insights)-repository["']|createAskRepository|createSttRepository|createSummaryRepository|createInsightsRepository`,
).filter((f) => !oldModules.includes(f));
if (stillUsed.length > 0) {
  process.stderr.write(
    `Still referenced, nothing deleted:\n${stillUsed.join("\n")}\n`,
  );
  finish();
  process.exit(1);
}

edit({
  file: "src/main/db/repositories/session.ts",
  id: "session-delete",
  changes: [
    [
      `  function deleteWithRelatedData(id: SessionId): { success: true } {
    const transaction = db.transaction(() => {
      db.prepare("DELETE FROM transcripts WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM ai_messages WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM summaries WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM sessions WHERE id = ?").run(id);
    });

    transaction();
    return { success: true };
  }

`,
      "",
    ],
    ["    deleteWithRelatedData,\n", ""],
  ],
});

for (const file of oldModules) deleteFile({ file, id: "delete" });
finish();
