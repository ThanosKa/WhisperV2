import {
  eventArgSchemas,
  type EventArgs,
  type EventChannel,
} from "@/shared/ipc";
import { WINDOW_NAMES } from "@/main/window/window-catalog";
import type { WindowName, Windows } from "@/main/window/window-manager";

type Queries = "openWindowNames" | "isOpen" | "isVisible" | "appDisplayId";
type Command = Exclude<keyof Windows, Queries>;

export type WindowsRequest = {
  [M in Command]: Parameters<Windows[M]> extends [infer Request]
    ? { method: M } & Request
    : { method: M };
}[Command];

type ReceivedEvent = [EventChannel, ...unknown[]];

export type WindowsRecorder = Windows & {
  readonly requests: WindowsRequest[];
  eventsTo(window: WindowName): ReceivedEvent[];
  argsSentTo<C extends EventChannel>(request: {
    window: WindowName;
    channel: C;
  }): EventArgs[C][];
  open(window: WindowName, options?: { visible?: boolean }): void;
  close(window: WindowName): void;
  reset(): void;
};

export function createWindowsRecorder({
  open = [...WINDOW_NAMES],
  visible = [],
}: { open?: WindowName[]; visible?: WindowName[] } = {}): WindowsRecorder {
  const initialOpen = [...open];
  const initialVisible = [...visible];
  const openWindows = new Set(initialOpen);
  const visibleWindows = new Set(initialVisible);
  const requests: WindowsRequest[] = [];
  let hiddenByToggle = new Set<WindowName>();
  const received: {
    window: WindowName;
    channel: EventChannel;
    args: unknown[];
  }[] = [];

  const deliver = <C extends EventChannel>({
    window,
    channel,
    args,
  }: {
    window: WindowName;
    channel: C;
    args: EventArgs[C];
  }) => {
    if (openWindows.has(window))
      received.push({ window, channel, args: structuredClone([...args]) });
  };
  const focus = ({ window }: { window: WindowName }) => {
    requests.push({ method: "focus", window });
    return openWindows.has(window);
  };

  return {
    requests,
    eventsTo: (window) =>
      received
        .filter((r) => r.window === window)
        .map((r): ReceivedEvent => [r.channel, ...r.args]),
    argsSentTo: ({ window, channel }) =>
      received
        .filter((r) => r.window === window && r.channel === channel)
        .map((r) => eventArgSchemas[channel].args.parse(r.args)),
    open(window, { visible: isVisible = false } = {}) {
      openWindows.add(window);
      if (isVisible) visibleWindows.add(window);
    },
    close(window) {
      openWindows.delete(window);
      visibleWindows.delete(window);
    },
    reset() {
      requests.length = 0;
      received.length = 0;
      openWindows.clear();
      visibleWindows.clear();
      hiddenByToggle.clear();
      initialOpen.forEach((window) => openWindows.add(window));
      initialVisible.forEach((window) => visibleWindows.add(window));
    },

    send(request) {
      requests.push({ method: "send", ...request });
      deliver(request);
    },
    broadcast({ channel, args }) {
      requests.push({ method: "broadcast", channel, args });
      openWindows.forEach((window) => deliver({ window, channel, args }));
    },
    openWindowNames: () => [...openWindows],
    isOpen: ({ window }) => openWindows.has(window),
    isVisible: ({ window }) =>
      openWindows.has(window) && visibleWindows.has(window),
    setVisibility({ window, visible: shouldBeVisible }) {
      requests.push({
        method: "setVisibility",
        window,
        visible: shouldBeVisible,
      });
      if (!openWindows.has(window)) return;
      if (shouldBeVisible) visibleWindows.add(window);
      else visibleWindows.delete(window);
    },
    toggleAllVisibility({ visible: shouldBeVisible }) {
      requests.push({
        method: "toggleAllVisibility",
        visible: shouldBeVisible,
      });
      const headerVisible =
        openWindows.has("header") && visibleWindows.has("header");
      if (!openWindows.has("header") || headerVisible === shouldBeVisible)
        return;
      if (shouldBeVisible) {
        hiddenByToggle.forEach((window) => visibleWindows.add(window));
        hiddenByToggle.clear();
        return;
      }
      hiddenByToggle = new Set(visibleWindows);
      visibleWindows.clear();
    },
    moveStep: ({ direction }) =>
      void requests.push({ method: "moveStep", direction }),
    moveToEdge: ({ direction }) =>
      void requests.push({ method: "moveToEdge", direction }),
    appDisplayId: () => null,
    focus,
    focusApp() {
      requests.push({ method: "focusApp" });
      return openWindows.size > 0;
    },
    loadUrl: ({ window, url }) =>
      void requests.push({ method: "loadUrl", window, url }),
    executeJavaScript({ window, code }) {
      requests.push({ method: "executeJavaScript", window, code });
      return Promise.resolve(undefined);
    },
    reload: ({ window }) => void requests.push({ method: "reload", window }),
    setIgnoreMouseEvents: ({ window, ignore }) =>
      void requests.push({ method: "setIgnoreMouseEvents", window, ignore }),
    destroyAll() {
      requests.push({ method: "destroyAll" });
      openWindows.clear();
      visibleWindows.clear();
    },
  };
}
