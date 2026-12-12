import { resolve } from "node:path";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

export default defineConfig({
  main: {
    resolve: { tsconfigPaths: true },
    build: {
      lib: { entry: { index: "src/main/entry.ts" } },
      rolldownOptions: {
        output: { dynamicImportInCjs: false },
      },
    },
  },
  preload: {
    resolve: { tsconfigPaths: true },
    build: {
      lib: { entry: "src/preload/preload.ts" },
    },
  },
  renderer: {
    root: "src/renderer",
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "src"),
        "@renderer": resolve(import.meta.dirname, "src/renderer"),
      },
    },
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
    ],
    build: {
      rolldownOptions: {
        input: {
          "recovery-toast": resolve(
            import.meta.dirname,
            "src/renderer/recovery-toast/index.html",
          ),
          settings: resolve(
            import.meta.dirname,
            "src/renderer/settings/index.html",
          ),
          plan: resolve(import.meta.dirname, "src/renderer/plan/index.html"),
          screenshot: resolve(
            import.meta.dirname,
            "src/renderer/screenshot/index.html",
          ),
          header: resolve(
            import.meta.dirname,
            "src/renderer/header/index.html",
          ),
          listen: resolve(
            import.meta.dirname,
            "src/renderer/listen/index.html",
          ),
          ask: resolve(import.meta.dirname, "src/renderer/ask/index.html"),
          "kosmos-proof": resolve(
            import.meta.dirname,
            "src/renderer/kosmos-proof/index.html",
          ),
        },
      },
    },
  },
});
