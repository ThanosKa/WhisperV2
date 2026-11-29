import { handle } from "./ipc/typed-ipc";

/** The app's own channels: the quit button, and the header's model reset. */
export function registerAppIpc({ quit }: { quit: () => void }) {
  handle({ channel: "quit-application", handler: () => quit() });
  // Model providers are server-only; the header still calls this, so it stays a no-op
  handle({
    channel: "model:re-initialize-state",
    handler: async () => ({ success: true }),
  });
}
