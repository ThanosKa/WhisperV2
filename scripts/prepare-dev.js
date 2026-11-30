const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const pnpmPath = process.env.npm_execpath || "pnpm";
const pnpm = (args) => {
  const [file, fileArgs] = /\.[cm]?js$/.test(pnpmPath)
    ? [process.execPath, [pnpmPath, ...args]]
    : [pnpmPath, args];
  execFileSync(file, fileArgs, {
    stdio: "inherit",
    cwd: path.join(__dirname, ".."),
  });
};

if (
  !fs.existsSync(path.join(__dirname, "..", "whisper_web", "out", "index.html"))
) {
  pnpm(["--filter", "whisper-frontend", "exec", "next", "build"]);
}
