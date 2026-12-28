import type { Windows } from "@/main/window/window-manager";
import { transparencyOf } from "@/shared/transparency";

const KEY = "transparency";

export type Transparency = ReturnType<typeof createTransparency>;

export type TransparencyStore = {
  get: (key: typeof KEY) => unknown;
  set: (key: typeof KEY, transparency: number) => void;
};

export function createTransparency({
  store,
  windows,
}: {
  store: TransparencyStore;
  windows: Pick<Windows, "broadcast">;
}) {
  return {
    get: (): number => transparencyOf(store.get(KEY)),
    set: ({ transparency }: { transparency: number }): number => {
      const saved = transparencyOf(transparency);
      store.set(KEY, saved);
      windows.broadcast({
        channel: "settings:transparency-changed",
        args: [saved],
      });
      return saved;
    },
  };
}
