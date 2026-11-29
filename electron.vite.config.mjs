import { defineConfig } from "electron-vite";
import rendererBuild from "./build.js";

const litRenderer = () => ({
  name: "whisper:lit-renderer",
  async buildStart() {
    await rendererBuild.buildRenderer();
    if (this.meta.watchMode) {
      for (const file of rendererBuild.rendererSourceFiles()) {
        this.addWatchFile(file);
      }
    }
  },
});

export default defineConfig({
  main: {
    resolve: { tsconfigPaths: true },
    build: {
      lib: { entry: { index: "src/main/entry.ts" } },
      rolldownOptions: {
        output: { dynamicImportInCjs: false },
      },
    },
    plugins: [litRenderer()],
  },
  preload: {
    resolve: { tsconfigPaths: true },
    build: {
      lib: { entry: "src/preload/preload.ts" },
    },
  },
});
