import type { WebContents } from "electron";
import type { EventArgs, EventChannel } from "@/shared/ipc-channels";

export function sendEvent<C extends EventChannel>({
  webContents,
  channel,
  args,
}: {
  webContents: Pick<WebContents, "send">;
  channel: C;
  args: EventArgs[C];
}): void {
  webContents.send(channel, ...args);
}
