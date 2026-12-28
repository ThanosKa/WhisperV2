const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "..", "..");
const log = [];
const touched = new Set();

function read(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function write({ file, text }) {
  fs.writeFileSync(path.join(root, file), text);
  touched.add(file);
}

const squash = (value) => value.replace(/[\s,]+/g, "");

function count({ text, needle }) {
  return text.split(needle).length - 1;
}

function edit({ file, id, changes }) {
  let text = read(file);
  for (const [from, to] of changes) {
    const found = count({ text, needle: from });
    if (found === 1) {
      text = text.replace(from, () => to);
      log.push({ id, file, status: "applied" });
    } else if (
      found === 0 &&
      (to === "" || squash(text).includes(squash(to)))
    ) {
      log.push({ id, file, status: "already applied" });
    } else {
      throw new Error(
        `${id} ${file}: expected exactly one match, found ${found} for:\n${from}`,
      );
    }
  }
  write({ file, text });
}

function insertAfter({ file, id, anchor, text }) {
  const current = read(file);
  if (current.includes(text)) {
    log.push({ id, file, status: "already applied" });
    return;
  }
  const found = count({ text: current, needle: anchor });
  if (found !== 1) {
    throw new Error(
      `${id} ${file}: expected exactly one anchor, found ${found} for:\n${anchor}`,
    );
  }
  write({ file, text: current.replace(anchor, () => anchor + text) });
  log.push({ id, file, status: "applied" });
}

function dropLines({ file, id, start, end = start, before }) {
  const lines = read(file).split("\n");
  const first = lines.flatMap((line, index) =>
    line.includes(start) ? [index] : [],
  );
  if (first.length === 0) {
    log.push({ id, file, status: "already applied" });
    return;
  }
  if (first.length > 1) {
    throw new Error(`${id} ${file}: "${start}" matches ${first.length} lines`);
  }
  const from = first[0];
  const stop = before ?? end;
  const found = lines.findIndex(
    (line, index) => index >= from && line.includes(stop),
  );
  if (found === -1) {
    throw new Error(`${id} ${file}: no line with "${stop}" after "${start}"`);
  }
  const to = before === undefined ? found : found - 1;
  lines.splice(from, to - from + 1);
  write({ file, text: lines.join("\n") });
  log.push({ id, file, status: "applied" });
}

function deleteFile({ file, id }) {
  const target = path.join(root, file);
  if (!fs.existsSync(target)) {
    log.push({ id, file, status: "already applied" });
    return;
  }
  fs.unlinkSync(target);
  log.push({ id, file, status: "deleted" });
}

function replaceFile({ file, id, text }) {
  const same = fs.existsSync(path.join(root, file)) && read(file) === text;
  if (!same) write({ file, text });
  log.push({ id, file, status: same ? "already applied" : "applied" });
}

function formatTouched() {
  const files = [...touched].filter((file) =>
    fs.existsSync(path.join(root, file)),
  );
  if (files.length === 0) return;
  execFileSync(path.join(root, "node_modules", ".bin", "oxfmt"), files, {
    cwd: root,
    stdio: "inherit",
  });
}

function finish() {
  formatTouched();
  const summary = log.reduce((acc, { status }) => {
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {});
  process.stdout.write(`${JSON.stringify(summary)}\n`);
}

module.exports = {
  edit,
  insertAfter,
  dropLines,
  deleteFile,
  replaceFile,
  finish,
};
