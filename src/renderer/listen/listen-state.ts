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
  mode: string;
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
}: {
  topBarHeight: number;
  contentHeight: number;
}): number {
  return clampHeight({ height: topBarHeight + contentHeight });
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
