import { Badge } from "@whisper/ui/components/badge";
import { Button } from "@whisper/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@whisper/ui/components/dropdown-menu";
import { AlertTriangle, ChevronDown, Lock, RotateCw } from "lucide-react";
import { useState } from "react";
import { askFailureNotice } from "@/renderer/shared/agent-failure";
import { openPricing } from "@/renderer/shared/external-links";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import {
  AI_MODEL_IDS,
  AI_MODELS,
  EFFORTS,
  type AiChoice,
  type AiModelId,
  type Effort,
} from "@/shared/agent-contract";
import {
  EFFORT_OPTIONS,
  applyChanged,
  applyLoaded,
  applySaved,
  effortLabel,
  loadingPicker,
  modelOptions,
  pickChoice,
  shownChoice,
  type AiUse,
  type PickerState,
} from "./ai-picker-state";

export const MODEL_MENU_ROOM = 360;

export type AiPicker = {
  state: PickerState;
  choose: (choice: Partial<AiChoice>) => void;
  retry: () => void;
};

export function useAiPicker({ use }: { use: AiUse }): AiPicker {
  const [state, setState] = useState<PickerState>(loadingPicker);

  const load = () =>
    window.api.settings
      .getAi()
      .then((result) => setState(applyLoaded({ result })))
      .catch(() => setState({ kind: "failed", code: "network" }));

  useMountEffect(() => void load());
  useIpcEvent({
    channel: "auth:user-state-changed",
    listener: () => void load(),
  });
  useIpcEvent({
    channel: "settings:ai-changed",
    listener: (settings) =>
      setState((state) => applyChanged({ state, settings })),
  });

  const choose = (choice: Partial<AiChoice>) => {
    if (state.kind !== "loaded") return;
    const before = state.settings;
    const pick = pickChoice({ settings: before, use, choice });
    if (pick.kind === "locked") {
      openPricing();
      return;
    }
    if (pick.kind === "unchanged") return;
    setState({ kind: "loaded", settings: pick.settings, saveFailed: false });
    window.api.settings
      .setAi(pick.change)
      .then((result) => setState(applySaved({ before, result })))
      .catch(() =>
        setState({ kind: "loaded", settings: before, saveFailed: true }),
      );
  };

  const retry = () => {
    setState(loadingPicker);
    void load();
  };

  return { state, choose, retry };
}

const LOCKED_TITLE = "Start a new chat to change the model";

export function AiChoiceMenu({
  picker,
  use,
  chatChoice,
  locked,
  onOpenChange,
}: {
  picker: AiPicker;
  use: AiUse;
  chatChoice?: AiChoice | undefined;
  locked: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { state, choose, retry } = picker;
  const choice = shownChoice({ state, use, chatChoice });
  if (choice === undefined && state.kind === "failed")
    return (
      <Button
        variant="ghost"
        size="sm"
        title={`${askFailureNotice(state.code).text} Click to try again.`}
        className="min-w-0 gap-1.5 font-sans text-muted-foreground"
        onClick={retry}
      >
        <RotateCw aria-hidden className="size-3" />
        Model unavailable
      </Button>
    );
  if (choice === undefined) return null;
  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        disabled={locked}
        render={
          <Button
            variant="ghost"
            size="sm"
            title={locked ? LOCKED_TITLE : "Model and effort"}
            className="min-w-0 gap-1.5 font-sans data-disabled:opacity-70 data-popup-open:bg-accent"
          />
        }
      >
        {locked && <Lock aria-hidden className="size-3" />}
        <span className="truncate text-foreground">
          {AI_MODELS[choice.model].label}
        </span>
        <span className="text-muted-foreground">
          {effortLabel({ effort: choice.effort })}
        </span>
        {locked ? (
          <span className="sr-only">, {LOCKED_TITLE.toLowerCase()}</span>
        ) : (
          <ChevronDown aria-hidden className="size-3" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        sideOffset={6}
        collisionAvoidance={{ side: "none" }}
        className="max-h-none w-80 font-sans"
      >
        {state.kind === "failed" && (
          <p className="m-0 px-2 py-1.5 text-caption text-muted-foreground">
            {askFailureNotice(state.code).text}
          </p>
        )}
        {state.kind === "loaded" && (
          <>
            {state.saveFailed && (
              <p className="m-0 px-2 py-1.5 text-caption text-destructive">
                Could not save your choice. Try again.
              </p>
            )}
            <DropdownMenuRadioGroup
              aria-label="Model"
              value={state.settings[use].model}
              onValueChange={(value: string) => {
                const model = modelOf(value);
                if (model) choose({ model });
              }}
            >
              {modelOptions({ settings: state.settings }).map((option) => (
                <DropdownMenuRadioItem
                  key={option.model}
                  value={option.model}
                  closeOnClick
                  className="items-start py-2"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      {option.label}
                      {option.locked && (
                        <Badge variant="gray" className="gap-1">
                          <Lock aria-hidden className="size-2.5" />
                          Pro
                        </Badge>
                      )}
                    </span>
                    <span className="text-caption text-muted-foreground">
                      {option.description}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="[&>svg:last-child]:ms-0">
                Effort
                <span className="ms-auto text-muted-foreground">
                  {effortLabel({ effort: state.settings[use].effort })}
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent
                align="end"
                className="max-h-none w-64 font-sans"
              >
                <p className="m-0 px-2 pt-1.5 pb-1 text-caption text-muted-foreground">
                  Higher effort gives more thorough answers, but takes longer
                  and uses more Credits.
                </p>
                <DropdownMenuRadioGroup
                  aria-label="Effort"
                  value={state.settings[use].effort}
                  onValueChange={(value: string) => {
                    const effort = effortOf(value);
                    if (effort) choose({ effort });
                  }}
                >
                  {EFFORT_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem
                      key={option.effort}
                      value={option.effort}
                      closeOnClick
                    >
                      {option.label}
                      {option.recommended && (
                        <Badge variant="secondary">Recommended</Badge>
                      )}
                      {option.warning !== null && (
                        <Badge variant="amber" className="gap-1">
                          <AlertTriangle
                            aria-hidden
                            className="size-2.5 text-current"
                          />
                          Uses far more Credits
                        </Badge>
                      )}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const modelOf = (value: string): AiModelId | undefined =>
  AI_MODEL_IDS.find((model) => model === value);
const effortOf = (value: string): Effort | undefined =>
  EFFORTS.find((effort) => effort === value);
