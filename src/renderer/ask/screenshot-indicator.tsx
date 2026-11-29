import type { MouseEvent } from 'react';
import type { ScreenshotData } from '../../shared/ipcTypes';
import { screenshotLabel } from './ask-text';

// The label under a question asked with a screenshot. While the pointer is over it, the screenshot
// preview window shows the image just below it; leaving it hides the preview (main waits a moment,
// so the pointer can move into the preview). The screenshot spec hides this label by its class.

// The preview opens 100 px left of the label and 4 px under it
const PREVIEW_OFFSET_X = -100;
const PREVIEW_GAP_Y = 4;

export function ScreenshotIndicator({ screenshot }: { screenshot: ScreenshotData }) {
    const showPreview = (event: MouseEvent<HTMLDivElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const position = {
            x: Math.round(rect.left + window.screenX + PREVIEW_OFFSET_X),
            y: Math.round(rect.bottom + window.screenY + PREVIEW_GAP_Y),
        };
        window.api.screenshot.show({ base64Data: screenshot.base64, position });
    };

    return (
        <div
            className="screenshot-indicator mt-1 block cursor-pointer py-0.5 text-right text-label text-muted-foreground transition-[color] hover:text-white-a90"
            onMouseEnter={showPreview}
            onMouseLeave={() => window.api.screenshot.hide()}
        >
            {screenshotLabel({ timestamp: screenshot.timestamp })}
        </div>
    );
}
