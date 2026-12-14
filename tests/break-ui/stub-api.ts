import type { WhisperApi } from "@/preload/preload";
import type { EventArgs, EventChannel } from "@/shared/ipc-channels";

type Feature = Exclude<keyof WhisperApi, "platform" | "env" | "events">;

export type ApiHandlers = { [F in Feature]?: Partial<WhisperApi[F]> };

type Listener = (...args: never[]) => void;

const listeners = new Map<EventChannel, Set<Listener>>();

export function emit<C extends EventChannel>({
  channel,
  args,
}: {
  channel: C;
  args: EventArgs[C];
}): void {
  for (const listener of listeners.get(channel) ?? []) {
    (listener as (...values: EventArgs[C]) => void)(...args);
  }
}

const on: WhisperApi["events"]["on"] = ({ channel, listener }) => {
  const set = listeners.get(channel) ?? new Set<Listener>();
  set.add(listener as Listener);
  listeners.set(channel, set);
  return () => set.delete(listener as Listener);
};

export function tellParent(message: {
  kind: "size";
  width?: number;
  height: number;
}): void {
  window.parent.postMessage(message, "*");
}

export function installApi({
  handlers,
  isMac,
}: {
  handlers: ApiHandlers;
  isMac: boolean;
}): void {
  const features = handlers as Record<
    string,
    Record<string, unknown> | undefined
  >;
  const feature = (name: string) =>
    new Proxy(
      {},
      {
        get: (_target, method: string) =>
          features[name]?.[method] ?? (() => Promise.resolve(undefined)),
      },
    );
  const api = new Proxy(
    {},
    {
      get: (_target, name: string) => {
        if (name === "platform") return { isLinux: false, isMacOS: isMac };
        if (name === "env") return { API_BASE_URL: "https://www.example.com" };
        if (name === "events") return { on };
        return feature(name);
      },
    },
  );
  window.api = api as WhisperApi;
  if (!isMac) {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    });
  }
}
