import { app, type DesktopCapturer, type Session, type Streams } from 'electron';
import path from 'node:path';
import type { Windows } from '../window/windowManager';
import { logger } from '../logger/logger';

// Where Listen's system audio comes from: on macOS the SystemAudioDump binary, elsewhere the
// loopback audio of the screen the renderer asks for with getDisplayMedia.

const log = logger.child({ module: 'AudioSources' });

/** Where the SystemAudioDump binary is, in the packaged app and in development. */
export function systemAudioPath(): string {
    return app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar.unpacked', 'src', 'renderer', 'assets', 'SystemAudioDump')
        : path.join(app.getAppPath(), 'src', 'renderer', 'assets', 'SystemAudioDump');
}

/** Answers the renderer's getDisplayMedia with the display the app is on and its loopback audio. */
export function handleDisplayMediaRequests({
    session,
    desktopCapturer,
    windows,
}: {
    session: Pick<Session, 'setDisplayMediaRequestHandler'>;
    desktopCapturer: Pick<DesktopCapturer, 'getSources'>;
    windows: Pick<Windows, 'appDisplayId'>;
}): void {
    session.setDisplayMediaRequestHandler((_request, callback) => {
        try {
            // Try to detect which display the app is on (prefer Ask window)
            const targetDisplayId = windows.appDisplayId();

            desktopCapturer
                .getSources({ types: ['screen'] })
                .then(sources => {
                    let videoSource = sources[0];
                    if (targetDisplayId != null) {
                        const idStr = String(targetDisplayId);
                        const byDisplayId = sources.find(s => String(s.display_id || '') === idStr);
                        if (byDisplayId) {
                            videoSource = byDisplayId;
                        } else {
                            const parsed = sources.find(s => {
                                const parts = String(s.id || '').split(':');
                                return parts.length >= 2 && parts[1] === idStr;
                            });
                            if (parsed) videoSource = parsed;
                        }
                    }
                    const streams: Streams = videoSource ? { video: videoSource, audio: 'loopback' } : { audio: 'loopback' };
                    callback(streams);
                })
                .catch(error => {
                    log.error({ err: error }, 'Failed to get desktop capturer sources');
                    callback({});
                });
        } catch (e) {
            log.error({ err: e }, 'DisplayMediaRequestHandler error');
            callback({});
        }
    });
}
