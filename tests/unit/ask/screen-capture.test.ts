import { describe, expect, test } from "vitest";
import {
  createScreenCapture,
  type ScreenSource,
} from "@/main/ask/screen-capture";

const screen = ({
  name,
  id,
  displayId = "",
}: {
  name: string;
  id: string;
  displayId?: string;
}): ScreenSource => ({
  id,
  display_id: displayId,
  thumbnail: { toJPEG: () => Buffer.from(name) },
});

const decoded = (base64: string | null) =>
  base64 === null ? null : Buffer.from(base64, "base64").toString();

const captureOn = ({
  sources,
  appDisplayId,
}: {
  sources: ScreenSource[] | Error;
  appDisplayId: number | null;
}) =>
  createScreenCapture({
    platform: "win32",
    capturer: {
      getSources: async () => {
        if (sources instanceof Error) throw sources;
        return sources;
      },
    },
    images: {
      createFromPath: () => {
        throw new Error("not used off macOS");
      },
    },
    windows: { appDisplayId: () => appDisplayId },
  });

describe("screen capture off macOS", () => {
  test("takes the screen the app is on, matched by its display id", async () => {
    const capture = captureOn({
      sources: [
        screen({ name: "left", id: "screen:1:0", displayId: "1" }),
        screen({ name: "right", id: "screen:2:0", displayId: "2" }),
      ],
      appDisplayId: 2,
    });

    expect(decoded(await capture())).toBe("right");
  });

  test("without a display id, matches the display inside the source id", async () => {
    const capture = captureOn({
      sources: [
        screen({ name: "left", id: "screen:1:0" }),
        screen({ name: "right", id: "screen:2:0" }),
      ],
      appDisplayId: 2,
    });

    expect(decoded(await capture())).toBe("right");
  });

  test("falls back to the first screen when none matches or the app has no window", async () => {
    const sources = [
      screen({ name: "left", id: "screen:1:0", displayId: "1" }),
      screen({ name: "right", id: "screen:2:0", displayId: "2" }),
    ];

    expect(decoded(await captureOn({ sources, appDisplayId: 9 })())).toBe(
      "left",
    );
    expect(decoded(await captureOn({ sources, appDisplayId: null })())).toBe(
      "left",
    );
  });

  test("gives no screenshot when there is no screen or the capture throws", async () => {
    expect(await captureOn({ sources: [], appDisplayId: 1 })()).toBeNull();
    expect(
      await captureOn({ sources: new Error("denied"), appDisplayId: 1 })(),
    ).toBeNull();
  });
});
