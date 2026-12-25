import { electronMock } from "@/tests/setup/electron-mocks";

type Method = "handle" | "on";

export const channelsRegisteredWith = (method: Method): unknown[] =>
  electronMock.ipcMain[method].mock.calls
    .map(([channel]): unknown => channel)
    .sort((a, b) =>
      String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0,
    );

export const fromRenderer = ({
  method,
  channel,
  args = [],
}: {
  method: Method;
  channel: string;
  args?: unknown[];
}): unknown => {
  const listener: unknown = electronMock.ipcMain[method].mock.calls.find(
    ([name]) => name === channel,
  )?.[1];
  if (typeof listener !== "function")
    throw new Error(`nothing registered on ${channel}`);
  return Reflect.apply(listener, undefined, [{}, ...args]);
};
