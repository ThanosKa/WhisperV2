import path from 'node:path';
import type { BrowserWindow } from 'electron';
import type { WindowName } from './windowManager';

// The one map from window to page. A window shows either its old Lit page (an HTML file under
// src/renderer/app, with the `?view=` that picks the component on content.html) or its React entry
// (src/renderer/<entry>/index.html, one electron-vite entry per window). A window ticket flips its
// line to `react` and deletes the window's Lit code; when no `lit` line is left, the Lit kind goes.
export type WindowPage = { kind: 'lit'; file: 'header.html' | 'content.html'; view?: string } | { kind: 'react'; entry: string };

export const WINDOW_PAGES = {
    header: { kind: 'lit', file: 'header.html' },
    listen: { kind: 'lit', file: 'content.html', view: 'listen' },
    ask: { kind: 'lit', file: 'content.html', view: 'ask' },
    settings: { kind: 'lit', file: 'content.html', view: 'settings' },
    plan: { kind: 'lit', file: 'content.html', view: 'plan' },
    screenshot: { kind: 'lit', file: 'content.html', view: 'screenshot' },
    recoveryToast: { kind: 'react', entry: 'recovery-toast' },
} as const satisfies Record<WindowName, WindowPage>;

// Main is bundled into out/main/. The Lit pages are served from src/renderer/app with their esbuild
// bundles in public/build/ (build.js); electron-vite builds the React entries into out/renderer/.
const LIT_PAGES_DIR = path.join(__dirname, '../../src/renderer/app');
const REACT_PAGES_DIR = path.join(__dirname, '../renderer');

/** Where a window's page loads from: a URL (the dev server) or a file with its query. */
export type PageLocation = { kind: 'url'; url: string } | { kind: 'file'; filePath: string; query?: Record<string, string> };

/**
 * In `pnpm dev`, electron-vite serves the React entries and passes the server's address
 * (`rendererUrl`); otherwise (the built app, the packaged app, the e2e suite) they load from
 * out/renderer/. The Lit pages always load from their files.
 */
export function pageLocation({ page, rendererUrl }: { page: WindowPage; rendererUrl: string | undefined }): PageLocation {
    switch (page.kind) {
        case 'lit': {
            const filePath = path.join(LIT_PAGES_DIR, page.file);
            return page.view === undefined ? { kind: 'file', filePath } : { kind: 'file', filePath, query: { view: page.view } };
        }
        case 'react':
            return rendererUrl === undefined
                ? { kind: 'file', filePath: path.join(REACT_PAGES_DIR, page.entry, 'index.html') }
                : { kind: 'url', url: `${rendererUrl}/${page.entry}/index.html` };
    }
}

/** Loads the page the map names for this window. */
export function loadPage({ win, location }: { win: BrowserWindow; location: PageLocation }): Promise<void> {
    switch (location.kind) {
        case 'url':
            return win.loadURL(location.url);
        case 'file':
            return location.query === undefined ? win.loadFile(location.filePath) : win.loadFile(location.filePath, { query: location.query });
    }
}
