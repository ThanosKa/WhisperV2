import path from 'node:path';
import type { BrowserWindow } from 'electron';
import type { WindowName } from './window-manager';

// The one map from window to page: each window's React entry (src/renderer/<entry>/index.html, one
// electron-vite entry per window).
export type WindowPage = { entry: string };

export const WINDOW_PAGES = {
    header: { entry: 'header' },
    listen: { entry: 'listen' },
    ask: { entry: 'ask' },
    settings: { entry: 'settings' },
    plan: { entry: 'plan' },
    screenshot: { entry: 'screenshot' },
    recoveryToast: { entry: 'recovery-toast' },
} as const satisfies Record<WindowName, WindowPage>;

// Main is bundled into out/main/; electron-vite builds the React entries into out/renderer/.
const PAGES_DIR = path.join(__dirname, '../renderer');

/** Where a window's page loads from: a URL (the dev server) or a file. */
export type PageLocation = { kind: 'url'; url: string } | { kind: 'file'; filePath: string };

/**
 * In `pnpm dev`, electron-vite serves the entries and passes the server's address (`rendererUrl`);
 * otherwise (the built app, the packaged app, the e2e suite) they load from out/renderer/.
 */
export function pageLocation({ page, rendererUrl }: { page: WindowPage; rendererUrl: string | undefined }): PageLocation {
    return rendererUrl === undefined
        ? { kind: 'file', filePath: path.join(PAGES_DIR, page.entry, 'index.html') }
        : { kind: 'url', url: `${rendererUrl}/${page.entry}/index.html` };
}

/** Loads the page the map names for this window. */
export function loadPage({ win, location }: { win: BrowserWindow; location: PageLocation }): Promise<void> {
    switch (location.kind) {
        case 'url':
            return win.loadURL(location.url);
        case 'file':
            return win.loadFile(location.filePath);
    }
}
