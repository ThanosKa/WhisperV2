import { desktopCapturer } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import util from 'node:util';
import { execFile as execFileCallback } from 'node:child_process';
import type { Windows } from '../window/windowManager';
import { errorMessage } from '../logger/errors';
import { logger } from '../logger/logger';

// The screenshot Ask sends with a question: macOS `screencapture`, else Electron's desktopCapturer
// on the display the app is on. The composition root hands it to Ask as `captureScreen`.

const log = logger.child({ module: 'ScreenCapture' });

const execFile = util.promisify(execFileCallback);

export type ScreenshotResult =
    | { success: true; base64: string; width: number | null | undefined; height: number | null | undefined }
    | { success: false; error: string };

// sharp is optional: without it the screenshot is sent at full size.
const sharpLoading = import('sharp').then(
    module => {
        log.info('Sharp module loaded successfully');
        return module.default;
    },
    (error: unknown) => {
        log.warn({ err: error }, 'Sharp module not available');
        log.warn('Screenshot functionality will work with reduced image processing capabilities');
        return null;
    }
);

async function captureWithScreencapture(): Promise<ScreenshotResult> {
    try {
        const tempPath = path.join(os.tmpdir(), `screenshot-${Date.now()}.jpg`);

        await execFile('screencapture', ['-x', '-t', 'jpg', tempPath]);

        const imageBuffer = await fs.promises.readFile(tempPath);
        await fs.promises.unlink(tempPath);

        const sharp = await sharpLoading;
        if (sharp) {
            try {
                const resizedBuffer = await sharp(imageBuffer).resize({ height: 384 }).jpeg({ quality: 80 }).toBuffer();
                const base64 = resizedBuffer.toString('base64');
                const metadata = await sharp(resizedBuffer).metadata();
                return { success: true, base64, width: metadata.width, height: metadata.height };
            } catch (sharpError) {
                log.warn({ err: sharpError }, 'Sharp module failed, falling back to basic image processing');
            }
        }

        log.info('Using fallback image processing (no resize/compression)');
        return { success: true, base64: imageBuffer.toString('base64'), width: null, height: null };
    } catch (error) {
        log.error({ err: error }, 'Failed to capture screenshot');
        return { success: false, error: errorMessage(error) };
    }
}

async function captureWithDesktopCapturer({ windows }: { windows: Pick<Windows, 'appDisplayId'> }): Promise<ScreenshotResult> {
    try {
        // The display the app is on (the Ask window's, else the header's)
        let targetDisplayId: number | null = null;
        try {
            targetDisplayId = windows.appDisplayId();
        } catch {
            // No reference window: use the first screen.
        }

        const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1920, height: 1080 } });

        let source = sources[0];
        if (!source) {
            throw new Error('No screen sources available');
        }
        if (targetDisplayId !== null) {
            const targetId = String(targetDisplayId);
            const matchByDisplayId = sources.find(s => String(s.display_id || '') === targetId);
            if (matchByDisplayId) {
                source = matchByDisplayId;
            } else {
                const parsedMatch = sources.find(s => {
                    const parts = String(s.id || '').split(':');
                    return parts.length >= 2 && parts[1] === targetId;
                });
                if (parsedMatch) source = parsedMatch;
            }
        }
        const buffer = source.thumbnail.toJPEG(70);
        const size = source.thumbnail.getSize();

        return { success: true, base64: buffer.toString('base64'), width: size.width, height: size.height };
    } catch (error) {
        log.error({ err: error }, 'Failed to capture screenshot using desktopCapturer');
        return { success: false, error: errorMessage(error) };
    }
}

/** Takes a screenshot of the screen the app is on. */
export function captureScreenshot({ windows }: { windows: Pick<Windows, 'appDisplayId'> }): Promise<ScreenshotResult> {
    return process.platform === 'darwin' ? captureWithScreencapture() : captureWithDesktopCapturer({ windows });
}
