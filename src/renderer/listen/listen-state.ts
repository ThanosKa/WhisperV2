import {
  listenFailureNotice,
  transcriptionStoppedNotice,
  type FailureNotice,
} from "@/renderer/shared/agent-failure";
import type { AgentFailureCode } from "@/shared/agent-contract";
import type { ListenMode, TranscriptionStop } from "@/shared/ipc-channels";

export type ViewMode = "insights" | "transcript";

export type SessionChange =
  | { kind: "started"; isNew: boolean }
  | { kind: "ended" }
  | { kind: "unchanged" };

export function sessionChange({
  wasActive,
  isActive,
  mode,
}: {
  wasActive: boolean;
  isActive: boolean;
  mode: ListenMode;
}): SessionChange {
  if (!wasActive && isActive)
    return { kind: "started", isNew: mode === "start" };
  if (wasActive && !isActive) return { kind: "ended" };
  return { kind: "unchanged" };
}

export function barTitle({
  isHovering,
  viewMode,
  elapsed,
}: {
  isHovering: boolean;
  viewMode: ViewMode;
  elapsed: string;
}): string {
  if (isHovering)
    return viewMode === "transcript" ? "Copy Transcript" : "Copy Analysis";
  return viewMode === "insights" ? "Live insights" : `Listening ${elapsed}`;
}

export function formatElapsed({ seconds }: { seconds: number }): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes.toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

export type Stopwatch =
  | { kind: "stopped"; elapsedMs: number }
  | { kind: "running"; elapsedMs: number; since: number };

export const stoppedStopwatch: Stopwatch = { kind: "stopped", elapsedMs: 0 };

export function stopwatchAfter({
  watch,
  change,
  now,
}: {
  watch: Stopwatch;
  change: SessionChange;
  now: number;
}): Stopwatch {
  switch (change.kind) {
    case "started":
      return {
        kind: "running",
        elapsedMs: change.isNew ? 0 : stoppedElapsed({ watch, now }),
        since: now,
      };
    case "ended":
      return { kind: "stopped", elapsedMs: stoppedElapsed({ watch, now }) };
    case "unchanged":
      return watch;
  }
}

const stoppedElapsed = ({ watch, now }: { watch: Stopwatch; now: number }) =>
  watch.kind === "running"
    ? watch.elapsedMs + (now - watch.since)
    : watch.elapsedMs;

export function stopwatchSeconds({
  watch,
  now,
}: {
  watch: Stopwatch;
  now: number;
}): number {
  return Math.floor(stoppedElapsed({ watch, now }) / 1000);
}

export function selectedPresetValue({
  presetId,
}: {
  presetId: string | null;
}): string {
  return presetId ?? "";
}

const MIN_WINDOW_HEIGHT = 250;
const MAX_WINDOW_HEIGHT = 500;
const BORDER_PADDING = 10;
const RESIZE_TOLERANCE = 5;

const clampHeight = ({ height }: { height: number }) =>
  Math.max(MIN_WINDOW_HEIGHT, Math.min(MAX_WINDOW_HEIGHT, height));

export function idealWindowHeight({
  topBarHeight,
  contentHeight,
  footerHeight,
  menuRoom,
}: {
  topBarHeight: number;
  contentHeight: number;
  footerHeight: number;
  menuRoom: number;
}): number {
  return (
    clampHeight({ height: topBarHeight + contentHeight + footerHeight }) +
    menuRoom
  );
}

export function needsResize({
  containerHeight,
  windowHeight,
}: {
  containerHeight: number;
  windowHeight: number;
}): boolean {
  return (
    Math.abs(
      windowHeight - clampHeight({ height: containerHeight + BORDER_PADDING }),
    ) > RESIZE_TOLERANCE
  );
}

export function listenNotice({
  stopped,
  failure,
}: {
  stopped: TranscriptionStop | null;
  failure: AgentFailureCode | null;
}): FailureNotice | null {
  if (stopped !== null) return transcriptionStoppedNotice(stopped);
  return failure === null ? null : listenFailureNotice(failure);
}
