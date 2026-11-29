const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const RENDERER_DIR = path.join(__dirname, "src", "renderer");

const baseConfig = {
  bundle: true,
  platform: "browser",
  format: "esm",
  loader: { ".js": "jsx" },
  sourcemap: true,
  external: ["electron"],
  define: {
    "process.env.NODE_ENV": `"${process.env.NODE_ENV || "development"}"`,
  },
};

const entryPoints = [
  { in: "src/renderer/app/header-controller.js", out: "public/build/header" },
  { in: "src/renderer/app/whisper-app.js", out: "public/build/content" },
  {
    in: "src/renderer/app/recovery-toast.js",
    out: "public/build/recovery-toast",
  },
];

async function buildRenderer() {
  await Promise.all(
    entryPoints.map((point) =>
      esbuild.build({
        ...baseConfig,
        absWorkingDir: __dirname,
        entryPoints: [point.in],
        outfile: `${point.out}.js`,
      }),
    ),
  );
}

function rendererSourceFiles() {
  return fs
    .readdirSync(RENDERER_DIR, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

module.exports = { buildRenderer, rendererSourceFiles };
