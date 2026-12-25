import type { App } from "electron";

export function startSingleInstance({
  app,
  exit,
  loadApp,
}: {
  app: Pick<App, "setName" | "requestSingleInstanceLock" | "quit">;
  exit: (code: number) => void;
  loadApp: () => Promise<unknown>;
}): Promise<unknown> {
  app.setName("Whisper");

  if (!app.requestSingleInstanceLock()) {
    app.quit();
    exit(0);
    return Promise.resolve();
  }

  return loadApp();
}
