import type { BrowserWindow } from "electron";
import type { WindowName } from "@/shared/window-name";

export function createWindowRegistry() {
  const all = new Map<WindowName, BrowserWindow>();

  const get = (name: WindowName): BrowserWindow | null => {
    const win = all.get(name);
    return win && !win.isDestroyed() ? win : null;
  };
  const names = (): WindowName[] =>
    [...all.keys()].filter((name) => get(name) !== null);

  return {
    get,
    names,
    add: ({ name, win }: { name: WindowName; win: BrowserWindow }): void => {
      all.set(name, win);
    },
    remove: (name: WindowName): void => {
      all.delete(name);
    },
    includes: (win: BrowserWindow): boolean =>
      names().some((name) => all.get(name) === win),
  };
}
