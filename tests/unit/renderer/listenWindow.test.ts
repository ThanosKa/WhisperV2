import { describe, expect, test } from 'vitest';
import {
    barTitle,
    formatElapsed,
    idealWindowHeight,
    needsResize,
    selectedPresetValue,
    sessionChange,
} from '../../../src/renderer/listen/listen-state';

// The listen window's own rules, as the Lit ListenView kept them: the session's start and end, the
// bar's title and timer, and the window's height between 250 and 500 px.

describe('the session', () => {
    test('a session that begins clears the transcript and the insights only when it is new, not resumed', () => {
        expect(sessionChange({ wasActive: false, isActive: true, mode: 'start' })).toEqual({ kind: 'started', isNew: true });
        expect(sessionChange({ wasActive: false, isActive: true, mode: 'resume' })).toEqual({ kind: 'started', isNew: false });
    });

    test('a session that stops is an end, whatever the mode (a quota stop is one too)', () => {
        expect(sessionChange({ wasActive: true, isActive: false, mode: 'stop' })).toEqual({ kind: 'ended' });
        expect(sessionChange({ wasActive: true, isActive: false, mode: 'quotaExceeded' })).toEqual({ kind: 'ended' });
    });

    test('a repeated state is no change', () => {
        expect(sessionChange({ wasActive: true, isActive: true, mode: 'start' })).toEqual({ kind: 'unchanged' });
        expect(sessionChange({ wasActive: false, isActive: false, mode: 'stop' })).toEqual({ kind: 'unchanged' });
    });
});

describe('the bar', () => {
    test('says what a click on the copy button copies while the pointer is over it', () => {
        expect(barTitle({ isHovering: true, viewMode: 'transcript', elapsed: '00:05' })).toBe('Copy Transcript');
        expect(barTitle({ isHovering: true, viewMode: 'insights', elapsed: '00:05' })).toBe('Copy Analysis');
    });

    test('otherwise says Live insights, or the time listened beside the transcript', () => {
        expect(barTitle({ isHovering: false, viewMode: 'insights', elapsed: '00:05' })).toBe('Live insights');
        expect(barTitle({ isHovering: false, viewMode: 'transcript', elapsed: '00:05' })).toBe('Listening 00:05');
    });

    test('the timer reads minutes and seconds, two digits each', () => {
        expect(formatElapsed({ seconds: 0 })).toBe('00:00');
        expect(formatElapsed({ seconds: 65 })).toBe('01:05');
        expect(formatElapsed({ seconds: 3599 })).toBe('59:59');
        expect(formatElapsed({ seconds: 6000 })).toBe('100:00');
    });
});

describe('the preset select', () => {
    test('shows the chosen preset, or the empty choice when none is chosen', () => {
        expect(selectedPresetValue({ presetId: 'sales' })).toBe('sales');
        expect(selectedPresetValue({ presetId: null })).toBe('');
    });
});

describe('the window height', () => {
    test('is the bar plus the content, between 250 and 500', () => {
        expect(idealWindowHeight({ topBarHeight: 34, contentHeight: 300 })).toBe(334);
        expect(idealWindowHeight({ topBarHeight: 34, contentHeight: 50 })).toBe(250);
        expect(idealWindowHeight({ topBarHeight: 34, contentHeight: 900 })).toBe(500);
    });

    test('a resize is asked for when the window is more than 5 px off the content plus 10 px, clamped', () => {
        expect(needsResize({ containerHeight: 300, windowHeight: 310 })).toBe(false);
        expect(needsResize({ containerHeight: 300, windowHeight: 316 })).toBe(true);
        expect(needsResize({ containerHeight: 300, windowHeight: 305 })).toBe(false);
        expect(needsResize({ containerHeight: 100, windowHeight: 250 })).toBe(false);
        expect(needsResize({ containerHeight: 900, windowHeight: 500 })).toBe(false);
        expect(needsResize({ containerHeight: 900, windowHeight: 400 })).toBe(true);
    });
});
