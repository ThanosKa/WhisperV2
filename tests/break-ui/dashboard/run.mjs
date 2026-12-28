import { resolve } from "node:path";
import { createServer } from "vite";

const repo = resolve(import.meta.dirname, "../../..");
const SCRIPTS = { serve: "serve.ts", seed: "seed.ts" };

process.env.NODE_ENV = "test";

const [name = "", ...args] = process.argv.slice(2);
const script = Object.hasOwn(SCRIPTS, name) ? SCRIPTS[name] : undefined;
if (script === undefined) {
  process.stderr.write(`Use one of: ${Object.keys(SCRIPTS).join(", ")}\n`);
  process.exit(1);
}

const vite = await createServer({
  configFile: false,
  root: import.meta.dirname,
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: {
    alias: [
      {
        find: /^electron$/,
        replacement: resolve(import.meta.dirname, "electron-stub.ts"),
      },
      { find: /^@\/tests\//, replacement: `${resolve(repo, "tests")}/` },
      { find: /^@\//, replacement: `${resolve(repo, "src")}/` },
    ],
  },
});

try {
  const { main } = await vite.ssrLoadModule(
    resolve(import.meta.dirname, script),
  );
  await main({ args, repo });
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
} finally {
  await vite.close();
}
