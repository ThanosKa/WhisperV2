import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import rendererBuild from './build.js';

// Builds the Lit renderer with build.js (esbuild) as part of the main build, so `electron-vite build`
// builds the whole app, and `electron-vite dev --watch` rebuilds the renderer and restarts the app
// when a renderer file changes. It builds whatever Lit is left until the last window is React.
const litRenderer = () => ({
    name: 'whisper:lit-renderer',
    async buildStart() {
        await rendererBuild.buildRenderer();
        if (this.meta.watchMode) {
            for (const file of rendererBuild.rendererSourceFiles()) {
                this.addWatchFile(file);
            }
        }
    },
});

// Main and preload are built as CommonJS (package.json has no "type": "module"): a sandboxed
// preload must be CommonJS, and main keeps `__dirname`. Dependencies stay in node_modules.
export default defineConfig({
    main: {
        build: {
            // The entry takes the single-instance lock, then loads src/main/index.ts (src/main/entry.ts).
            lib: { entry: { index: 'src/main/entry.ts' } },
            rolldownOptions: {
                // An optional dependency loaded with `import()` (sharp) is loaded with `require`, as
                // before the bundle: `require` reads a package in app.asar and its unpacked binaries.
                output: { dynamicImportInCjs: false },
            },
        },
        plugins: [litRenderer()],
    },
    preload: {
        build: {
            lib: { entry: 'src/preload/preload.ts' },
        },
    },
    // The React windows: one HTML entry per window, built into out/renderer/<entry>/index.html and
    // served by the dev server in `pnpm dev`. windowManager's window-to-page map
    // (src/main/window/windowPages.ts) points each migrated window at its entry.
    renderer: {
        root: 'src/renderer',
        resolve: { alias: { '@renderer': resolve(import.meta.dirname, 'src/renderer') } },
        plugins: [react(), tailwindcss()],
        build: {
            rolldownOptions: {
                input: {
                    'recovery-toast': resolve(import.meta.dirname, 'src/renderer/recovery-toast/index.html'),
                    settings: resolve(import.meta.dirname, 'src/renderer/settings/index.html'),
                    plan: resolve(import.meta.dirname, 'src/renderer/plan/index.html'),
                    screenshot: resolve(import.meta.dirname, 'src/renderer/screenshot/index.html'),
                    header: resolve(import.meta.dirname, 'src/renderer/header/index.html'),
                    listen: resolve(import.meta.dirname, 'src/renderer/listen/index.html'),
                    ask: resolve(import.meta.dirname, 'src/renderer/ask/index.html'),
                },
            },
        },
    },
});
