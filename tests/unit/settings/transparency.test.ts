import { describe, expect, test } from "vitest";
import { createTransparency } from "@/main/settings/transparency";
import { transparencyOf } from "@/shared/transparency";
import { createWindowsRecorder } from "@/tests/support/windows-recorder";

describe("transparencyOf", () => {
  test.each([
    [55, 55],
    [0, 0],
    [100, 100],
    [-20, 0],
    [140, 100],
    [62, 60],
    [63, 65],
    [97.6, 100],
  ])("reads %s as %s: clamped to 0 to 100, in steps of 5", (value, read) => {
    expect(transparencyOf(value)).toBe(read);
  });

  test.each([undefined, null, "70", Number.NaN, Number.POSITIVE_INFINITY, {}])(
    "reads %s as the default 55",
    (value) => {
      expect(transparencyOf(value)).toBe(55);
    },
  );
});

describe("createTransparency", () => {
  const settingsFile = (saved: Record<string, unknown> = {}) => {
    const file = new Map(Object.entries(saved));
    return {
      file,
      store: {
        get: (key: string) => file.get(key),
        set: (key: string, value: unknown) => void file.set(key, value),
      },
    };
  };

  test("reads 55 from a settings file saved before the setting existed", () => {
    const { store } = settingsFile({ users: { default: {} } });
    expect(
      createTransparency({ store, windows: createWindowsRecorder() }).get(),
    ).toBe(55);
  });

  test("saves a change as a step, tells every window, and keeps it after a restart", () => {
    const { file, store } = settingsFile();
    const windows = createWindowsRecorder();

    expect(
      createTransparency({ store, windows }).set({ transparency: 83 }),
    ).toBe(85);

    expect(file.get("transparency")).toBe(85);
    for (const window of ["header", "ask", "settings"] as const)
      expect(
        windows.argsSentTo({
          window,
          channel: "settings:transparency-changed",
        }),
      ).toEqual([[85]]);
    const restarted = createTransparency({
      store,
      windows: createWindowsRecorder(),
    });
    expect(restarted.get()).toBe(85);
  });
});
