const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const {
  deleteFile,
  dropLines,
  edit,
  replaceFile,
  finish,
} = require("./lib/edit");

const root = path.join(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));

function gitGrep({ pattern, exclude = [] }) {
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
        "scripts",
        "docs",
        ":!whisper_web/node_modules",
        ":!scripts/codemods",
        ...exclude.map((file) => `:!${file}`),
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

function replaceAll({ file, from, to }) {
  const text = read(file);
  const next = text.split(from).join(to);
  if (next !== text) replaceFile({ file, id: "replace", text: next });
}

const oldCurrentUser = "src/main/db/current-user.ts";
const newCurrentUser = "src/main/auth/current-user.ts";
if (exists(oldCurrentUser)) {
  replaceFile({
    file: newCurrentUser,
    id: "move-current-user",
    text: read(oldCurrentUser),
  });
  deleteFile({ file: oldCurrentUser, id: "move-current-user" });
}
for (const file of gitGrep({ pattern: "main/db/current-user" })) {
  replaceAll({
    file,
    from: "@/main/db/current-user",
    to: "@/main/auth/current-user",
  });
}

edit({
  file: "src/main/db/database.ts",
  id: "default-user",
  changes: [
    ['import { DEFAULT_USER_ID } from "./default-user";\n', ""],
    ['import { nowSeconds } from "./now-seconds";\n', ""],
  ],
});
dropLines({
  file: "src/main/db/database.ts",
  id: "default-user",
  start: "    insertDefaultUser(db);",
});
dropLines({
  file: "src/main/db/database.ts",
  id: "default-user",
  start: "const insertDefaultUser = ",
  before: "const deleteEmptySessions = ",
});
const defaultUserCallers = gitGrep({
  pattern: "DEFAULT_USER_ID|db/default-user",
  exclude: ["src/main/db/default-user.ts"],
});
if (defaultUserCallers.length > 0) {
  throw new Error(
    `DEFAULT_USER_ID still used in ${defaultUserCallers.join(", ")}`,
  );
}
deleteFile({ file: "src/main/db/default-user.ts", id: "default-user" });

const userRepository = "src/main/db/repositories/user.ts";
dropLines({
  file: userRepository,
  id: "user-update-delete",
  start: "  function update({",
  before: "  return { findOrCreate, getById, update, deleteById };",
});
edit({
  file: userRepository,
  id: "user-update-delete",
  changes: [
    [
      "  return { findOrCreate, getById, update, deleteById };",
      "  return { findOrCreate, getById };",
    ],
    ['import { SessionIdSchema } from "@/shared/session-id";\n', ""],
    ["const SessionIdRowSchema = z.object({ id: SessionIdSchema });\n\n", ""],
  ],
});

dropLines({
  file: "tests/unit/db/repositories.test.ts",
  id: "user-update-delete",
  start: '  test("update changes one user and does nothing without a user"',
  before: '  test("mergeCloudPlan adds the plan',
});

const flag = /^\s*(currentUserMode|hasCurrentUser|currentUserId): .*\n/gm;
for (const file of gitGrep({
  pattern: "^[[:space:]]*(currentUserMode|hasCurrentUser|currentUserId): ",
})) {
  replaceFile({
    file,
    id: "user-state-flags",
    text: read(file).replace(flag, ""),
  });
}

finish();
