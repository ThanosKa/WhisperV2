import { CheckSquare, Eye } from "lucide-react";
import { useReducer, useRef, useState } from "react";
import { Button } from "@whisper/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whisper/ui/components/select";
import type { ResolvedPreset } from "@/shared/preset";
import {
  AiChoiceMenu,
  MODEL_MENU_ROOM,
  useAiPicker,
} from "@/renderer/shared/ai-picker";
import { CopyGlyph } from "@/renderer/shared/copy-glyph";
import { FailureNoticeView } from "@/renderer/shared/failure-notice";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { ResetAfter } from "@/renderer/shared/reset-after";
import { RunOnMount } from "@/renderer/shared/run-on-mount";
import {
  barTitle,
  formatElapsed,
  idealWindowHeight,
  listenNotice,
  needsResize,
  selectedPresetValue,
  sessionChange,
  stoppedStopwatch,
  stopwatchAfter,
  stopwatchSeconds,
  type Stopwatch,
  type ViewMode,
} from "./listen-state";
import { TranscriptView } from "./transcript-view";
import { SummaryView } from "./summary-view";
import {
  emptySummary,
  insightOf,
  PLACEHOLDER_DELAY_MS,
  summaryReducer,
  summaryText,
  type SummaryAction,
  type SummaryState,
} from "./summary-state";
import {
  emptyTranscript,
  transcriptReducer,
  transcriptText,
  type TranscriptAction,
  type TranscriptState,
} from "./transcript-state";
import { useAudioCapture } from "./use-audio-capture";

const PANEL =
  "relative box-border flex h-auto max-h-125 min-h-62.5 w-full flex-col overflow-hidden rounded-2xl text-body text-foreground";

const DOT =
  "size-1 rounded-full bg-foreground/90 motion-safe:animate-listen-bounce";

const COPIED_FOR_MS = 1500;
const HEIGHT_THROTTLE_MS = 16;
const FIRST_HEIGHT_DELAY_MS = 200;
const FOLLOW_UPS_SCROLL_DELAY_MS = 200;
const TRANSCRIPT_SCROLL_RESTORE_DELAY_MS = 10;
const BOTTOM_TOLERANCE = 10;

const listenTranscriptReducer = (
  state: TranscriptState,
  action: TranscriptAction,
) => transcriptReducer({ state, action });
const listenSummaryReducer = (state: SummaryState, action: SummaryAction) =>
  summaryReducer({ state, action });

export function ListenWindow() {
  const [viewMode, setViewMode] = useState<ViewMode>("insights");
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [hasCompletedRecording, setHasCompletedRecording] = useState(false);
  const [elapsed, setElapsed] = useState(() => formatElapsed({ seconds: 0 }));
  const [isHovering, setIsHovering] = useState(false);
  const [copied, setCopied] = useState(false);
  const [presets, setPresets] = useState<ResolvedPreset[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [transcript, dispatchTranscript] = useReducer(
    listenTranscriptReducer,
    emptyTranscript,
  );
  const [summary, dispatchSummary] = useReducer(
    listenSummaryReducer,
    emptySummary,
  );

  const panel = useRef<HTMLDivElement>(null);
  const topBar = useRef<HTMLDivElement>(null);
  const shownView = useRef<HTMLDivElement>(null);
  const transcriptContainer = useRef<HTMLDivElement>(null);
  const insightsContainer = useRef<HTMLDivElement>(null);
  const sessionActive = useRef(false);
  const stopwatch = useRef<Stopwatch>(stoppedStopwatch);
  const transcriptScrollTop = useRef(0);
  const followsTranscript = useRef(false);
  const heightThrottled = useRef(false);

  const footer = useRef<HTMLDivElement>(null);
  const menuOpen = useRef(false);
  const picker = useAiPicker({ use: "listen" });
  useAudioCapture();

  const adjustHeight = () => {
    const bar = topBar.current;
    const content = shownView.current;
    const foot = footer.current;
    if (bar === null || content === null || foot === null) return;
    const height = idealWindowHeight({
      topBarHeight: bar.offsetHeight,
      contentHeight: content.scrollHeight,
      footerHeight: foot.offsetHeight,
      menuRoom: menuOpen.current ? MODEL_MENU_ROOM : 0,
    });
    window.api.listen.adjustWindowHeight({ height }).catch(() => undefined);
  };

  const makeRoomForMenu = (open: boolean) => {
    menuOpen.current = open;
    adjustHeight();
  };

  const adjustHeightThrottled = () => {
    if (heightThrottled.current) return;
    adjustHeight();
    heightThrottled.current = true;
    setTimeout(() => {
      heightThrottled.current = false;
    }, HEIGHT_THROTTLE_MS);
  };

  useMountEffect(() => {
    const first = setTimeout(() => adjustHeight(), FIRST_HEIGHT_DELAY_MS);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (
          needsResize({
            containerHeight: entry.contentRect.height,
            windowHeight: window.innerHeight,
          })
        )
          adjustHeightThrottled();
      }
    });
    if (panel.current !== null) observer.observe(panel.current);
    return () => {
      clearTimeout(first);
      observer.disconnect();
    };
  });

  const followTranscript = () => {
    adjustHeightThrottled();
    if (!followsTranscript.current) return;
    followsTranscript.current = false;
    const scroll = setTimeout(() => {
      const container = transcriptContainer.current;
      if (container !== null) container.scrollTop = container.scrollHeight;
    });
    return () => clearTimeout(scroll);
  };

  useIpcEvent({
    channel: "listen:force-height-recalc",
    listener: () => adjustHeightThrottled(),
  });

  useIpcEvent({
    channel: "listen:session-state-changed",
    listener: ({ isActive, mode }) => {
      const change = sessionChange({
        wasActive: sessionActive.current,
        isActive,
        mode,
      });
      sessionActive.current = isActive;
      stopwatch.current = stopwatchAfter({
        watch: stopwatch.current,
        change,
        now: Date.now(),
      });
      switch (change.kind) {
        case "started":
          setHasCompletedRecording(false);
          setIsSessionActive(true);
          if (change.isNew) {
            dispatchTranscript({ kind: "reset" });
            dispatchSummary({ kind: "reset" });
            dispatchSummary({ kind: "await-placeholder" });
          }
          return;
        case "ended":
          setHasCompletedRecording(true);
          setIsSessionActive(false);
          return;
        case "unchanged":
          return;
      }
    },
  });

  const tickElapsed = () => {
    const show = () =>
      setElapsed(
        formatElapsed({
          seconds: stopwatchSeconds({
            watch: stopwatch.current,
            now: Date.now(),
          }),
        }),
      );
    show();
    const timer = setInterval(show, 1000);
    return () => clearInterval(timer);
  };

  const scrollToFollowUps = () => {
    const container = insightsContainer.current;
    const title = container?.querySelector('[data-section="followups"]');
    if (!container || !title || summary.allFollowUps.length === 0) return;
    const titleRect = title.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const titleTop = titleRect.top - containerRect.top;
    container.scrollTo({
      top: Math.max(
        0,
        titleTop - containerRect.height / 2 + titleRect.height / 2,
      ),
      behavior: "smooth",
    });
  };

  useIpcEvent({
    channel: "listen:stt-update",
    listener: (update) => {
      const container = transcriptContainer.current;
      followsTranscript.current =
        container !== null &&
        container.scrollTop + container.clientHeight >=
          container.scrollHeight - BOTTOM_TOLERANCE;
      dispatchTranscript({ kind: "update", update });
    },
  });
  useIpcEvent({
    channel: "listen:transcription-stopped",
    listener: (reason) => dispatchTranscript({ kind: "stopped", reason }),
  });
  useIpcEvent({
    channel: "listen:analysis-failed",
    listener: (code) => dispatchSummary({ kind: "analysis-failed", code }),
  });
  useIpcEvent({
    channel: "listen:insights",
    listener: (payload) =>
      dispatchSummary({ kind: "insight", payload: insightOf({ payload }) }),
  });
  useIpcEvent({
    channel: "listen:sync-conversation-history",
    listener: (history) =>
      dispatchSummary({ kind: "history-synced", length: history.length }),
  });

  const askAbout = ({ text }: { text: string }) => {
    window.api.listen.sendQuestionFromSummary({ text }).catch(() => undefined);
  };

  const loadPresets = () =>
    window.api.listen.listAnalysisPresets().then(setPresets, () => undefined);

  useMountEffect(() => {
    let cancelled = false;
    void Promise.all([
      window.api.listen.getAnalysisPreset(),
      window.api.listen.listAnalysisPresets(),
    ]).then(
      ([{ presetId }, list]) => {
        if (cancelled) return;
        setPresets(list);
        setSelectedPresetId(presetId || null);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  });

  useIpcEvent({
    channel: "listen:presets-updated",
    listener: () => void loadPresets(),
  });

  const choosePreset = ({ value }: { value: string }) => {
    const presetId = value || null;
    setSelectedPresetId(presetId);
    window.api.listen.setAnalysisPreset({ presetId }).catch(() => undefined);
  };

  const toggleViewMode = () => {
    if (viewMode === "transcript" && transcriptContainer.current !== null)
      transcriptScrollTop.current = transcriptContainer.current.scrollTop;
    setViewMode(viewMode === "insights" ? "transcript" : "insights");
  };

  const restoreTranscriptScroll = () => {
    if (transcriptContainer.current !== null)
      transcriptContainer.current.scrollTop = transcriptScrollTop.current;
  };

  const copy = () => {
    if (copied) return;
    const text =
      viewMode === "transcript"
        ? transcriptText({ messages: transcript.messages })
        : summaryText({ latest: summary.latest });
    void navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      () => undefined,
    );
  };

  const presetItems = presets.map((preset) => ({
    value: preset.id,
    label: preset.title,
  }));

  const notice = listenNotice({
    stopped: transcript.stopped,
    failure: summary.failure,
  });

  const showListeningDots =
    !isHovering && viewMode === "transcript" && isSessionActive;

  return (
    <div className="box-border block max-h-125 min-h-62.5 w-100 max-w-100 min-w-100 cursor-default font-sans select-none">
      <RunOnMount key={viewMode} run={() => adjustHeight()} />
      {viewMode === "transcript" && (
        <ResetAfter
          ms={TRANSCRIPT_SCROLL_RESTORE_DELAY_MS}
          onElapsed={restoreTranscriptScroll}
        />
      )}
      {hasCompletedRecording && <RunOnMount run={() => adjustHeight()} />}
      {hasCompletedRecording && (
        <ResetAfter
          ms={FOLLOW_UPS_SCROLL_DELAY_MS}
          onElapsed={scrollToFollowUps}
        />
      )}
      {transcript.updates !== 0 && (
        <RunOnMount key={transcript.updates} run={followTranscript} />
      )}
      {isSessionActive && <RunOnMount run={tickElapsed} />}
      {summary.awaiting !== 0 && (
        <ResetAfter
          key={summary.awaiting}
          ms={PLACEHOLDER_DELAY_MS}
          onElapsed={() => dispatchSummary({ kind: "placeholder-elapsed" })}
        />
      )}
      {copied && (
        <ResetAfter ms={COPIED_FOR_MS} onElapsed={() => setCopied(false)} />
      )}
      <div ref={panel} data-glass className={PANEL}>
        <div
          ref={topBar}
          className="relative z-1 box-border flex h-10 w-full shrink-0 items-center gap-1.5 border-b border-border ps-4 pe-1.5"
        >
          <span className="min-w-0 flex-1 truncate text-small font-medium tabular-nums">
            {barTitle({ isHovering, viewMode, elapsed })}
          </span>
          <Select
            items={presetItems}
            value={selectedPresetValue({ presetId: selectedPresetId })}
            onValueChange={(value) => {
              if (value !== null) choosePreset({ value });
            }}
          >
            <SelectTrigger
              aria-label="Analysis preset"
              className="box-border h-6 w-auto min-w-26 ps-2 pe-1.5 font-sans text-small"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {presetItems.map((preset) => (
                <SelectItem key={preset.value} value={preset.value}>
                  {preset.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="sm"
            className="font-sans"
            onClick={toggleViewMode}
          >
            {viewMode === "insights" ? (
              <Eye data-icon="inline-start" />
            ) : (
              <CheckSquare data-icon="inline-start" />
            )}
            {viewMode === "insights" ? "Show Transcript" : "Show Insights"}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Copy"
            onClick={copy}
            onMouseEnter={() => setIsHovering(true)}
            onMouseLeave={() => setIsHovering(false)}
          >
            <CopyGlyph copied={copied} className="size-3.5" />
          </Button>
        </div>

        <div ref={shownView} className="block w-full">
          {notice !== null && (
            <FailureNoticeView notice={notice} className="mx-3 mt-3 w-auto" />
          )}
          {viewMode === "transcript" ? (
            <TranscriptView
              messages={transcript.messages}
              containerRef={transcriptContainer}
            />
          ) : (
            <SummaryView
              state={summary}
              hasCompletedRecording={hasCompletedRecording}
              onAsk={askAbout}
              containerRef={insightsContainer}
            />
          )}
        </div>

        <div
          ref={footer}
          className="mt-auto box-border flex h-9 w-full shrink-0 items-center justify-between gap-2 border-t border-border ps-1.5 pe-3"
        >
          <AiChoiceMenu
            picker={picker}
            use="listen"
            locked={false}
            onOpenChange={makeRoomForMenu}
          />
          {showListeningDots && (
            <div
              aria-hidden
              className="ms-auto inline-flex items-center gap-0.75"
            >
              <span className={DOT} />
              <span className={`${DOT} [animation-delay:0.2s]`} />
              <span className={`${DOT} [animation-delay:0.4s]`} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
