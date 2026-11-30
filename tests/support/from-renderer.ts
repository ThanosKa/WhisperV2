import { electronMock } from "@/tests/setup/electron-mocks";

type Method = "handle" | "on";

/** The channels registered with `ipcMain.handle` or `ipcMain.on`, in code-unit order. */
export const channelsRegisteredWith = (method: Method): unknown[] =>
  electronMock.ipcMain[method].mock.calls
    .map(([channel]): unknown => channel)
    .sort((a, b) =>
      String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0,
    );

/** Calls what was registered for a channel with the renderer's arguments, and returns its result. */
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
