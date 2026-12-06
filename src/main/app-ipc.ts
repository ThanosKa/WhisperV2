import { handle } from "./ipc/typed-ipc";

export function registerAppIpc({ quit }: { quit: () => void }) {
  handle({ channel: "app:quit-application", handler: () => quit() });
}
