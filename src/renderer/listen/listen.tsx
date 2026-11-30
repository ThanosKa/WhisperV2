import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import type { ResolvedPreset } from '@/shared/preset';
import { useIpcEvent } from '@/renderer/shared/hooks/use-ipc-event';
import {
    barTitle,
    formatElapsed,
    idealWindowHeight,
    needsResize,
    selectedPresetValue,
    sessionChange,
    type ViewMode,
} from './listen-state';
import { SttView } from './stt-view';
import { SummaryView } from './summary-view';
import { emptySummary, insightOf, PLACEHOLDER_DELAY_MS, summaryReducer, summaryText, type SummaryAction, type SummaryState } from './summary-state';
import {
    emptyTranscript,
    transcriptReducer,
    transcriptText,
    type TranscriptAction,
    type TranscriptState,
} from './transcript-state';
import { useAudioCapture } from './use-audio-capture';


const PANEL =
    'relative box-border flex h-auto max-h-125 min-h-62.5 w-full flex-col overflow-hidden rounded-xl border border-white-a40 bg-gray-11-a66 text-foreground listen-panel';

const BAR = 'relative z-1 box-border flex min-h-8 w-full shrink-0 items-center justify-between border-b border-border px-4 py-1.5';

const PRESET_SELECT =
    'h-6 min-w-30 cursor-pointer appearance-none rounded-control border border-white-a20 bg-gray-11-a80 py-1 pr-6 pl-2 font-helvetica text-label font-medium text-white-a90 outline-none transition-all listen-chevron hover:border-white-a30 hover:bg-gray-11-a90 hover:text-foreground focus:border-white-a40 focus:shadow-outline';

const PRESET_OPTION = 'bg-black-a90 p-2 font-helvetica text-label text-white-a90 hover:bg-border hover:text-foreground focus:bg-border focus:text-foreground';

const TOGGLE =
    'flex h-6 cursor-pointer items-center justify-center gap-1.25 rounded-control border-none bg-transparent px-2 py-1 font-helvetica-system text-label font-medium whitespace-nowrap text-white-a90 shadow-none outline-none transition-[background-color] hover:bg-border';

const COPY_BUTTON =
    'relative flex h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xs border-none bg-transparent p-1 font-helvetica-system text-white-a90 shadow-none outline-none transition-[background-color] hover:bg-white-a15';

const COPY_ICON = 'absolute top-1/2 left-1/2 -translate-1/2 transition-[opacity,scale] duration-(--transition-duration-base) ease-css-in-out';

const DOT = 'size-1 animate-listen-bounce rounded-circle bg-white-a90';

const COPIED_FOR_MS = 1500;
const HEIGHT_THROTTLE_MS = 16;
const FIRST_HEIGHT_DELAY_MS = 200;
const FOLLOW_UPS_SCROLL_DELAY_MS = 200;
const TRANSCRIPT_SCROLL_RESTORE_DELAY_MS = 10;
const BOTTOM_TOLERANCE = 10;

const listenTranscriptReducer = (state: TranscriptState, action: TranscriptAction) => transcriptReducer({ state, action });
const listenSummaryReducer = (state: SummaryState, action: SummaryAction) => summaryReducer({ state, action });

export function ListenWindow() {
    const [viewMode, setViewMode] = useState<ViewMode>('insights');
    const [isSessionActive, setIsSessionActive] = useState(false);
    const [hasCompletedRecording, setHasCompletedRecording] = useState(false);
    const [elapsed, setElapsed] = useState(() => formatElapsed({ seconds: 0 }));
    const [isHovering, setIsHovering] = useState(false);
    const [copied, setCopied] = useState(false);
    const [presets, setPresets] = useState<ResolvedPreset[]>([]);
    const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
    const [transcript, dispatchTranscript] = useReducer(listenTranscriptReducer, emptyTranscript);
    const [summary, dispatchSummary] = useReducer(listenSummaryReducer, emptySummary);

    const panel = useRef<HTMLDivElement>(null);
    const topBar = useRef<HTMLDivElement>(null);
    const shownView = useRef<HTMLDivElement>(null);
    const transcriptContainer = useRef<HTMLDivElement>(null);
    const insightsContainer = useRef<HTMLDivElement>(null);
    const sessionActive = useRef(false);
    const transcriptScrollTop = useRef(0);
    const followsTranscript = useRef(false);
    const heightThrottled = useRef(false);

    useAudioCapture();


    const adjustHeight = useEffectEvent(() => {
        const bar = topBar.current;
        const content = shownView.current;
        if (bar === null || content === null) return;
        const height = idealWindowHeight({ topBarHeight: bar.offsetHeight, contentHeight: content.scrollHeight });
        window.api.listen.adjustWindowHeight({ height }).catch(() => undefined);
    });

    const adjustHeightThrottled = useEffectEvent(() => {
        if (heightThrottled.current) return;
        adjustHeight();
        heightThrottled.current = true;
        setTimeout(() => {
            heightThrottled.current = false;
        }, HEIGHT_THROTTLE_MS);
    });

    useEffect(() => {
        const first = setTimeout(() => adjustHeight(), FIRST_HEIGHT_DELAY_MS);
        const observer = new ResizeObserver(entries => {
            for (const entry of entries) {
                if (needsResize({ containerHeight: entry.contentRect.height, windowHeight: window.innerHeight })) adjustHeightThrottled();
            }
        });
        if (panel.current !== null) observer.observe(panel.current);
        return () => {
            clearTimeout(first);
            observer.disconnect();
        };
    }, []);

    useEffect(() => {
        adjustHeight();
    }, [viewMode]);

    useEffect(() => {
        if (hasCompletedRecording) adjustHeight();
    }, [hasCompletedRecording]);

    useEffect(() => {
        if (transcript.updates === 0) return;
        adjustHeightThrottled();
        if (!followsTranscript.current) return;
        followsTranscript.current = false;
        const scroll = setTimeout(() => {
            const container = transcriptContainer.current;
            if (container !== null) container.scrollTop = container.scrollHeight;
        });
        return () => clearTimeout(scroll);
    }, [transcript.updates]);

    useIpcEvent({ channel: 'force-height-recalc', listener: () => adjustHeightThrottled() });


    useIpcEvent({
        channel: 'session-state-changed',
        listener: ({ isActive, mode }) => {
            const change = sessionChange({ wasActive: sessionActive.current, isActive, mode });
            sessionActive.current = isActive;
            switch (change.kind) {
                case 'started':
                    setHasCompletedRecording(false);
                    setIsSessionActive(true);
                    if (change.isNew) {
                        dispatchTranscript({ kind: 'reset' });
                        dispatchSummary({ kind: 'reset' });
                        dispatchSummary({ kind: 'await-placeholder' });
                    }
                    return;
                case 'ended':
                    setHasCompletedRecording(true);
                    setIsSessionActive(false);
                    return;
                case 'unchanged':
                    return;
            }
        },
    });

    useEffect(() => {
        if (!isSessionActive) return;
        const startedAt = Date.now();
        const timer = setInterval(() => setElapsed(formatElapsed({ seconds: Math.floor((Date.now() - startedAt) / 1000) })), 1000);
        return () => clearInterval(timer);
    }, [isSessionActive]);

    const scrollToFollowUps = useEffectEvent(() => {
        const container = insightsContainer.current;
        const title = container?.querySelector('[data-section="followups"]');
        if (!container || !title || summary.allFollowUps.length === 0) return;
        const titleRect = title.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const titleTop = titleRect.top - containerRect.top;
        container.scrollTo({ top: Math.max(0, titleTop - containerRect.height / 2 + titleRect.height / 2), behavior: 'smooth' });
    });

    useEffect(() => {
        if (!hasCompletedRecording) return;
        const timer = setTimeout(() => scrollToFollowUps(), FOLLOW_UPS_SCROLL_DELAY_MS);
        return () => clearTimeout(timer);
    }, [hasCompletedRecording]);


    useIpcEvent({
        channel: 'stt-update',
        listener: update => {
            const container = transcriptContainer.current;
            followsTranscript.current = container !== null && container.scrollTop + container.clientHeight >= container.scrollHeight - BOTTOM_TOLERANCE;
            dispatchTranscript({ kind: 'update', update });
        },
    });
    useIpcEvent({ channel: 'stt:quotaExceeded', listener: () => dispatchTranscript({ kind: 'quota-exceeded' }) });
    useIpcEvent({ channel: 'summary-update', listener: payload => dispatchSummary({ kind: 'insight', payload: insightOf({ payload }) }) });
    useIpcEvent({ channel: 'listen:sync-conversation-history', listener: history => dispatchSummary({ kind: 'history-synced', length: history.length }) });

    useEffect(() => {
        if (summary.awaiting === 0) return;
        const timer = setTimeout(() => dispatchSummary({ kind: 'placeholder-elapsed' }), PLACEHOLDER_DELAY_MS);
        return () => clearTimeout(timer);
    }, [summary.awaiting]);

    const askAbout = ({ text }: { text: string }) => {
        window.api.listen.sendQuestionFromSummary({ text }).catch(() => undefined);
    };


    const loadPresets = () => window.api.listen.listAnalysisPresets().then(setPresets, () => undefined);

    useEffect(() => {
        let cancelled = false;
        void Promise.all([window.api.listen.getAnalysisPreset(), window.api.listen.listAnalysisPresets()]).then(
            ([{ presetId }, list]) => {
                if (cancelled) return;
                setPresets(list);
                setSelectedPresetId(presetId || null);
            },
            () => undefined
        );
        return () => {
            cancelled = true;
        };
    }, []);

    useIpcEvent({ channel: 'presets-updated', listener: () => void loadPresets() });

    const choosePreset = ({ value }: { value: string }) => {
        const presetId = value || null;
        setSelectedPresetId(presetId);
        window.api.listen.setAnalysisPreset({ presetId }).catch(() => undefined);
    };


    const toggleViewMode = () => {
        if (viewMode === 'transcript' && transcriptContainer.current !== null) transcriptScrollTop.current = transcriptContainer.current.scrollTop;
        setViewMode(viewMode === 'insights' ? 'transcript' : 'insights');
    };

    useEffect(() => {
        if (viewMode !== 'transcript') return;
        const restore = setTimeout(() => {
            if (transcriptContainer.current !== null) transcriptContainer.current.scrollTop = transcriptScrollTop.current;
        }, TRANSCRIPT_SCROLL_RESTORE_DELAY_MS);
        return () => clearTimeout(restore);
    }, [viewMode]);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_FOR_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    const copy = () => {
        if (copied) return;
        const text = viewMode === 'transcript' ? transcriptText({ messages: transcript.messages }) : summaryText({ latest: summary.latest });
        void navigator.clipboard.writeText(text).then(() => setCopied(true), () => undefined);
    };

    const showListeningDots = !isHovering && viewMode === 'transcript' && isSessionActive;

    return (
        <div className="box-border block max-h-125 min-h-62.5 w-100 max-w-100 min-w-100 cursor-default font-helvetica-system select-none">
            <div ref={panel} className={PANEL}>
                <div ref={topBar} className={BAR}>
                    <div className="relative max-w-50 min-w-0 flex-1 overflow-hidden font-helvetica text-small font-medium whitespace-nowrap text-foreground">
                        <span className="bar-left-text-content inline-block">{barTitle({ isHovering, viewMode, elapsed })}</span>
                    </div>
                    <div className="box-border flex w-50 shrink-0 items-center justify-end gap-1 p-1">
                        <select className={PRESET_SELECT} value={selectedPresetValue({ presetId: selectedPresetId })} onChange={event => choosePreset({ value: event.target.value })}>
                            {presets.map(preset => (
                                <option key={preset.id} value={preset.id} className={PRESET_OPTION}>
                                    {preset.title}
                                </option>
                            ))}
                        </select>
                        <button type="button" className={TOGGLE} onClick={toggleViewMode}>
                            {viewMode === 'insights' ? (
                                <>
                                    <svg className="size-3 shrink-0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z" />
                                        <circle cx="12" cy="12" r="3" />
                                    </svg>
                                    <span>Show Transcript</span>
                                </>
                            ) : (
                                <>
                                    <svg className="size-3 shrink-0" width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M9 11l3 3L22 4" />
                                        <path d="M22 12v7a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h11" />
                                    </svg>
                                    <span>Show Insights</span>
                                </>
                            )}
                        </button>
                        <button
                            type="button"
                            className={COPY_BUTTON}
                            aria-label="Copy"
                            onClick={copy}
                            onMouseEnter={() => setIsHovering(true)}
                            onMouseLeave={() => setIsHovering(false)}
                        >
                            <svg
                                className={`${COPY_ICON} ${copied ? 'scale-50 opacity-0' : ''}`}
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                            </svg>
                            <svg
                                className={`${COPY_ICON} ${copied ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`}
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                            >
                                <path d="M20 6L9 17l-5-5" />
                            </svg>
                        </button>
                    </div>
                </div>

                <div ref={shownView} className="block w-full">
                    {viewMode === 'transcript' ? (
                        <SttView messages={transcript.messages} quotaExceeded={transcript.quotaExceeded} containerRef={transcriptContainer} />
                    ) : (
                        <SummaryView state={summary} hasCompletedRecording={hasCompletedRecording} onAsk={askAbout} containerRef={insightsContainer} />
                    )}
                </div>

                {showListeningDots && (
                    <div className="absolute right-3 bottom-2 z-10 inline-flex items-center gap-0.75">
                        <span className={DOT} />
                        <span className={`${DOT} [animation-delay:0.2s]`} />
                        <span className={`${DOT} [animation-delay:0.4s]`} />
                    </div>
                )}
            </div>
        </div>
    );
}
