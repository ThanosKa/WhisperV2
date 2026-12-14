import {
  AI_MODEL_IDS,
  AI_MODELS,
  EFFORTS,
  EFFORT_LABELS,
  type AgentFailureCode,
  type AiChoice,
  type AiModelId,
  type AiSettings,
  type AiSettingsChange,
  type AiSettingsResult,
  type Effort,
} from "@/shared/agent-contract";

export type AiUse = "ask" | "listen";

export type PickerState =
  | { kind: "loading" }
  | { kind: "loaded"; settings: AiSettings; saveFailed: boolean }
  | { kind: "failed"; code: AgentFailureCode };

export const loadingPicker: PickerState = { kind: "loading" };

export type ModelOption = {
  model: AiModelId;
  label: string;
  description: string;
  locked: boolean;
};

export function modelOptions({
  settings,
}: {
  settings: AiSettings;
}): ModelOption[] {
  return AI_MODEL_IDS.map((model) => ({
    model,
    ...AI_MODELS[model],
    locked: !settings.allowedModels.includes(model),
  }));
}

export type EffortOption = {
  effort: Effort;
  label: string;
  recommended: boolean;
  warning: string | null;
};

const shortEffort = (effort: Effort) =>
  EFFORT_LABELS[effort].replace(/ \(.*\)$/, "");

export const EFFORT_OPTIONS: EffortOption[] = EFFORTS.map((effort) => ({
  effort,
  label: shortEffort(effort),
  recommended: EFFORT_LABELS[effort].endsWith("(Recommended)"),
  warning: effort === "max" ? "Max uses far more Credits." : null,
}));

export const shownChoice = ({
  state,
  use,
  chatChoice,
}: {
  state: PickerState;
  use: AiUse;
  chatChoice: AiChoice | undefined;
}): AiChoice | undefined =>
  chatChoice ?? (state.kind === "loaded" ? state.settings[use] : undefined);

export const choiceLabel = ({ choice }: { choice: AiChoice }): string =>
  `${AI_MODELS[choice.model].label} · ${shortEffort(choice.effort)}`;

export const effortLabel = ({ effort }: { effort: Effort }): string =>
  shortEffort(effort);

export type Pick =
  | { kind: "save"; change: AiSettingsChange; settings: AiSettings }
  | { kind: "locked" }
  | { kind: "unchanged" };

export function pickChoice({
  settings,
  use,
  choice,
}: {
  settings: AiSettings;
  use: AiUse;
  choice: Partial<AiChoice>;
}): Pick {
  const next = { ...settings[use], ...choice };
  if (!settings.allowedModels.includes(next.model)) return { kind: "locked" };
  const current = settings[use];
  if (next.model === current.model && next.effort === current.effort)
    return { kind: "unchanged" };
  const change = { ask: settings.ask, listen: settings.listen, [use]: next };
  return { kind: "save", change, settings: { ...settings, ...change } };
}

export function applySaved({
  before,
  result,
}: {
  before: AiSettings;
  result: AiSettingsResult;
}): PickerState {
  return result.kind === "loaded"
    ? { kind: "loaded", settings: result.settings, saveFailed: false }
    : { kind: "loaded", settings: before, saveFailed: true };
}

export const applyLoaded = ({
  result,
}: {
  result: AiSettingsResult;
}): PickerState =>
  result.kind === "loaded"
    ? { kind: "loaded", settings: result.settings, saveFailed: false }
    : { kind: "failed", code: result.failure.code };

export const applyChanged = ({
  state,
  settings,
}: {
  state: PickerState;
  settings: AiSettings;
}): PickerState => ({
  kind: "loaded",
  settings,
  saveFailed: state.kind === "loaded" && state.saveFailed,
});
