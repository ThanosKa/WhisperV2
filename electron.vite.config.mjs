import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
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
  // The windows: one HTML entry per window, built into out/renderer/<entry>/index.html and served
  // by the dev server in `pnpm dev`. windowManager's window-to-page map
  // (src/main/window/window-pages.ts) points each window at its entry.
  renderer: {
    root: "src/renderer",
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "src"),
        "@renderer": resolve(import.meta.dirname, "src/renderer"),
      },
    },
    plugins: [react(), tailwindcss()],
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
        },
      },
    },
  },
});
