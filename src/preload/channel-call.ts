import { ipcRenderer } from "electron";
import type {
  InvokeChannel,
  InvokePayload,
  InvokeResult,
  SendChannel,
  SendPayload,
} from "@/shared/ipc";

type PayloadArgs<P> = [P] extends [undefined] ? [] : [payload: P];

export function invoke<C extends InvokeChannel>(channel: C) {
  return (
    ...payload: PayloadArgs<InvokePayload[C]>
  ): Promise<InvokeResult[C]> => ipcRenderer.invoke(channel, ...payload);
}

export function send<C extends SendChannel>(channel: C) {
  return (...payload: PayloadArgs<SendPayload[C]>): void => {
    ipcRenderer.send(channel, ...payload);
  };
}
