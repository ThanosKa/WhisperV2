// The listen window's own rules, as the Lit ListenView kept them.

export type ViewMode = 'insights' | 'transcript';

export type SessionChange = { kind: 'started'; isNew: boolean } | { kind: 'ended' } | { kind: 'unchanged' };

/**
 * What a `session-state-changed` event does. A session that starts clears the transcript and the
 * insights when it is new (`mode` is `start`) and keeps them when it is resumed; one that stops, for
 * any reason, ends the recording.
 */
export function sessionChange({ wasActive, isActive, mode }: { wasActive: boolean; isActive: boolean; mode: string }): SessionChange {
    if (!wasActive && isActive) return { kind: 'started', isNew: mode === 'start' };
    if (wasActive && !isActive) return { kind: 'ended' };
    return { kind: 'unchanged' };
}

/** The bar's title: what a click on copy copies while the pointer is over it, else the view's state. */
export function barTitle({ isHovering, viewMode, elapsed }: { isHovering: boolean; viewMode: ViewMode; elapsed: string }): string {
    if (isHovering) return viewMode === 'transcript' ? 'Copy Transcript' : 'Copy Analysis';
    return viewMode === 'insights' ? 'Live insights' : `Listening ${elapsed}`;
}

/** Seconds as `mm:ss`, two digits each (minutes keep counting past 99). */
export function formatElapsed({ seconds }: { seconds: number }): string {
    const minutes = Math.floor(seconds / 60);
    return `${minutes.toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}

/** The select's value: the chosen preset's id, or the empty choice when none is chosen. */
export function selectedPresetValue({ presetId }: { presetId: string | null }): string {
    return presetId ?? '';
}

const MIN_WINDOW_HEIGHT = 250;
const MAX_WINDOW_HEIGHT = 500;
// The panel's border and the room the window leaves around its content.
const BORDER_PADDING = 10;
// A window this close to the height it should have is left alone.
const RESIZE_TOLERANCE = 5;

const clampHeight = ({ height }: { height: number }) => Math.max(MIN_WINDOW_HEIGHT, Math.min(MAX_WINDOW_HEIGHT, height));

/** The window height to ask main for: the bar plus the shown view's content, between 250 and 500 px. */
export function idealWindowHeight({ topBarHeight, contentHeight }: { topBarHeight: number; contentHeight: number }): number {
    return clampHeight({ height: topBarHeight + contentHeight });
}

/** Whether the panel's new height calls for a resize: the window is more than 5 px off. */
export function needsResize({ containerHeight, windowHeight }: { containerHeight: number; windowHeight: number }): boolean {
    return Math.abs(windowHeight - clampHeight({ height: containerHeight + BORDER_PADDING })) > RESIZE_TOLERANCE;
}
