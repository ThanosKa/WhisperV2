import { ipcRenderer } from "electron";
import type {
  InvokeChannel,
  InvokePayload,
  InvokeResult,
  SendChannel,
  SendPayload,
} from "@/shared/ipc-channels";

type WithoutPayload<P extends Record<string, unknown>> = {
  [C in keyof P]: [P[C]] extends [undefined] ? C : never;
}[keyof P];

export function invoke<C extends WithoutPayload<InvokePayload> & InvokeChannel>(
  channel: C,
) {
  return (): Promise<InvokeResult[C]> => ipcRenderer.invoke(channel);
}

export function invokeWith<
  C extends Exclude<InvokeChannel, WithoutPayload<InvokePayload>>,
>(channel: C) {
  return (payload: InvokePayload[C]): Promise<InvokeResult[C]> =>
    ipcRenderer.invoke(channel, payload);
}

export function send<C extends WithoutPayload<SendPayload> & SendChannel>(
  channel: C,
) {
  return (): void => {
    ipcRenderer.send(channel);
  };
}

export function sendWith<
  C extends Exclude<SendChannel, WithoutPayload<SendPayload>>,
>(channel: C) {
  return (payload: SendPayload[C]): void => {
    ipcRenderer.send(channel, payload);
  };
}
