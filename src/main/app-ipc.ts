import { handle } from "./ipc/typed-ipc";

export function registerAppIpc({ quit }: { quit: () => void }) {
  handle({ channel: "quit-application", handler: () => quit() });
  handle({
    channel: "model:re-initialize-state",
    handler: async () => ({ success: true }),
  });
}
