import { ipcMain } from "electron";
import {
  invokePayloadSchemas,
  sendPayloadSchemas,
  type InvokeChannel,
  type InvokeParsedPayload,
  type InvokeResult,
  type SendChannel,
  type SendParsedPayload,
} from "@/shared/ipc-channels";
import { recordStep } from "@/main/error-reports/steps";
import { logger } from "@/main/logger/logger";

const log = logger.child({ module: "Ipc" });

type InvokeHandlers = {
  [C in InvokeChannel]: (
    payload: InvokeParsedPayload[C],
  ) => InvokeResult[C] | Promise<InvokeResult[C]>;
};
type SendHandlers = {
  [C in SendChannel]: (payload: SendParsedPayload[C]) => void;
};

export type IpcHandlers = InvokeHandlers & SendHandlers;

const isInvokeChannel = (name: string): name is InvokeChannel =>
  name in invokePayloadSchemas;
const isSendChannel = (name: string): name is SendChannel =>
  name in sendPayloadSchemas;

function logRefused({
  channel,
  issues,
}: {
  channel: string;
  issues: unknown;
}): void {
  log.error({ channel, issues }, "IPC payload failed its schema");
}

function handleChannel<C extends InvokeChannel>({
  channel,
  handlers,
}: {
  channel: C;
  handlers: Partial<InvokeHandlers>;
}): void {
  const handler = handlers[channel];
  if (handler === undefined) return;
  const schema = invokePayloadSchemas[channel].payload;
  ipcMain.handle(channel, async (_event, payload: unknown) => {
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      logRefused({ channel, issues: parsed.error.issues });
      throw new Error(`Invalid payload on IPC channel ${channel}`);
    }
    recordStep({ channel, payload: parsed.data });
    return handler(parsed.data);
  });
}

function onChannel<C extends SendChannel>({
  channel,
  handlers,
}: {
  channel: C;
  handlers: Partial<SendHandlers>;
}): void {
  const listener = handlers[channel];
  if (listener === undefined) return;
  const schema = sendPayloadSchemas[channel].payload;
  ipcMain.on(channel, (_event, payload: unknown) => {
    const parsed = schema.safeParse(payload);
    if (parsed.success) listener(parsed.data);
    else logRefused({ channel, issues: parsed.error.issues });
  });
}

export function registerHandlers<H extends Partial<IpcHandlers>>(
  handlers: H,
): H {
  for (const channel of Object.keys(handlers)) {
    if (isInvokeChannel(channel)) handleChannel({ channel, handlers });
    else if (isSendChannel(channel)) onChannel({ channel, handlers });
  }
  return handlers;
}
