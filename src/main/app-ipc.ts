import { registerHandlers, type IpcHandlers } from "./ipc/typed-ipc";

export function registerAppIpc({ quit }: { quit: () => void }) {
  return registerHandlers({
    "app:quit-application": () => quit(),
  } satisfies Partial<IpcHandlers>);
}
