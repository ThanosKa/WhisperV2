import path from "node:path";
import type { BrowserWindow } from "electron";

export type WindowPage = { entry: string };

const PAGES_DIR = path.join(__dirname, "../renderer");

export type PageLocation =
  | { kind: "url"; url: string }
  | { kind: "file"; filePath: string };

export function pageLocation({
  page,
  rendererUrl,
}: {
  page: WindowPage;
  rendererUrl: string | undefined;
}): PageLocation {
  return rendererUrl === undefined
    ? { kind: "file", filePath: path.join(PAGES_DIR, page.entry, "index.html") }
    : { kind: "url", url: `${rendererUrl}/${page.entry}/index.html` };
}

export function loadPage({
  win,
  location,
}: {
  win: BrowserWindow;
  location: PageLocation;
}): Promise<void> {
  switch (location.kind) {
    case "url":
      return win.loadURL(location.url);
    case "file":
      return win.loadFile(location.filePath);
  }
}
