import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { readApiBaseUrlArgument } from "@/shared/preload-arguments";
import type { EventArgs, EventChannel } from "@/shared/ipc-channels";
import { channelApi, eventChannels } from "./channel-api.generated";

function on<C extends EventChannel>({
  channel,
  listener,
}: {
  channel: C;
  listener: (...args: EventArgs[C]) => void;
}): () => void {
  if (!eventChannels.includes(channel))
    throw new Error(`${channel} is not an event channel`);
  const registered: (event: IpcRendererEvent, ...args: EventArgs[C]) => void = (
    _event,
    ...args
  ) => listener(...args);
  ipcRenderer.on(channel, registered);
  return () => {
    ipcRenderer.removeListener(channel, registered);
  };
}

const api = {
  platform: {
    isLinux: process.platform === "linux",
    isMacOS: process.platform === "darwin",
  },

  env: {
    API_BASE_URL: readApiBaseUrlArgument(process.argv) ?? "",
  },

  events: { on },

  ...channelApi,
};

export type WhisperApi = typeof api;

contextBridge.exposeInMainWorld("api", api);
