import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { SourcesOptions, nativeImage } from "electron";
import { logger } from "@/main/logger/logger";
import type { Windows } from "@/main/window/window-manager";

const log = logger.child({ module: "ScreenCapture" });

const run = promisify(execFile);

export type CaptureScreen = () => Promise<string | null>;

export type ScreenSource = {
  id: string;
  display_id: string;
  thumbnail: { toJPEG: (quality: number) => Buffer };
};

export type ScreenSources = {
  getSources: (options: SourcesOptions) => Promise<ScreenSource[]>;
};

const MAC_HEIGHT = 384;
const MAC_QUALITY = 80;
const OTHER_SIZE = { width: 1920, height: 1080 };
const OTHER_QUALITY = 70;

async function macScreenshot({
  images,
}: {
  images: Pick<typeof nativeImage, "createFromPath">;
}): Promise<string | null> {
  const folder = await mkdtemp(join(tmpdir(), "whisper-ask-"));
  try {
    const file = join(folder, "screen.jpg");
    await run("screencapture", ["-x", "-t", "jpg", file]);
    const image = images.createFromPath(file);
    if (image.isEmpty()) {
      log.warn("screencapture wrote no readable image");
      return null;
    }
    return image
      .resize({ height: MAC_HEIGHT, quality: "best" })
      .toJPEG(MAC_QUALITY)
      .toString("base64");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

function screenOfApp({
  sources,
  displayId,
}: {
  sources: ScreenSource[];
  displayId: number | null;
}): ScreenSource | undefined {
  if (displayId === null) return sources[0];
  const wanted = String(displayId);
  return (
    sources.find(({ display_id }) => display_id === wanted) ??
    sources.find(({ id }) => id.split(":")[1] === wanted) ??
    sources[0]
  );
}

async function sourceScreenshot({
  capturer,
  windows,
}: {
  capturer: ScreenSources;
  windows: Pick<Windows, "appDisplayId">;
}): Promise<string | null> {
  const sources = await capturer.getSources({
    types: ["screen"],
    thumbnailSize: OTHER_SIZE,
  });
  const source = screenOfApp({ sources, displayId: windows.appDisplayId() });
  if (source === undefined) {
    log.warn("No screen to capture");
    return null;
  }
  return source.thumbnail.toJPEG(OTHER_QUALITY).toString("base64");
}

export function createScreenCapture({
  platform,
  capturer,
  images,
  windows,
}: {
  platform: NodeJS.Platform;
  capturer: ScreenSources;
  images: Pick<typeof nativeImage, "createFromPath">;
  windows: Pick<Windows, "appDisplayId">;
}): CaptureScreen {
  return async () => {
    try {
      return platform === "darwin"
        ? await macScreenshot({ images })
        : await sourceScreenshot({ capturer, windows });
    } catch (err) {
      log.error({ err, platform }, "Screen capture failed");
      return null;
    }
  };
}
