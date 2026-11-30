import type { MouseEvent } from 'react';
import type { ScreenshotData } from '@/shared/ipc-types';
import { screenshotLabel } from './ask-text';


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
