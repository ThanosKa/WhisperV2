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
import {
  RadioCard,
  RadioCardDescription,
  RadioCardTitle,
  RadioGroup,
} from "@whisper/ui/components/radio-group";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@whisper/ui/components/segmented-control";
import { AlertTriangle, ChevronDown, Lock, RotateCw } from "lucide-react";
import { useState, type SVGProps } from "react";
import { askFailureNotice } from "@/renderer/shared/agent-failure";
import { BusyButton } from "@/renderer/shared/busy-button";
import { openPricing, openPricingPage } from "@/renderer/shared/external-links";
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
  choiceLabel,
  effortLabel,
  loadingPicker,
  modelOptions,
  pickChoice,
  shownChoice,
  type AiUse,
  type PickerState,
} from "./ai-picker-state";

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

export function AiChoiceButton({
  picker,
  use,
  chatChoice,
  open,
  locked,
  onToggle,
}: {
  picker: AiPicker;
  use: AiUse;
  chatChoice?: AiChoice | undefined;
  open: boolean;
  locked: boolean;
  onToggle: () => void;
}) {
  const { state } = picker;
  const choice = shownChoice({ state, use, chatChoice });
  if (choice === undefined) return null;
  return (
    <Button
      size="sm"
      variant="secondary"
      className="relative h-6 max-w-full min-w-0 shrink-0 gap-1 px-2 font-sans text-caption text-muted-foreground transition-[background-color,color] hover:not-data-disabled:text-foreground aria-disabled:cursor-default aria-disabled:opacity-60 data-popup-open:bg-accent data-popup-open:text-foreground"
      aria-expanded={open}
      aria-disabled={locked || undefined}
      data-popup-open={open && !locked ? "" : undefined}
      title={
        locked ? "Start a new chat to change the model" : "Model and effort"
      }
      onClick={locked ? undefined : onToggle}
    >
      {locked && <LockIcon className="size-3" />}
      <span className="truncate">{choiceLabel({ choice })}</span>
      {locked && (
        <span className="sr-only">, start a new chat to change the model</span>
      )}
      {!locked && <ChevronDownIcon className="size-3" />}
    </Button>
  );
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

export function AiChoicePanel({
  picker,
  use,
}: {
  picker: AiPicker;
  use: AiUse;
}) {
  const { state, choose } = picker;
  if (state.kind === "loading") return null;
  if (state.kind === "failed")
    return (
      <p className="text-caption text-muted-foreground">
        {askFailureNotice(state.code).text}
      </p>
    );

  const current = state.settings[use];
  const maxWarning = EFFORT_OPTIONS.find(
    (option) => option.effort === current.effort,
  )?.warning;
  const recommended = EFFORT_OPTIONS.find((option) => option.recommended);

  return (
    <div className="flex flex-col gap-2.5">
      <RadioGroup
        aria-label={use === "listen" ? "Listen model" : "Model"}
        value={current.model}
        onValueChange={(value) => {
          const model = modelOf(value);
          if (model) choose({ model });
        }}
        className="grid-cols-1 gap-1.5"
      >
        {modelOptions({ settings: state.settings }).map((option) => (
          <div key={option.model} className="relative flex">
            <RadioCard
              value={option.model}
              disabled={option.locked}
              className={`flex-1 gap-2 p-2.5 font-sans ${option.locked ? "pb-10" : ""}`}
            >
              <RadioCardTitle className="flex items-center gap-1 text-small">
                {option.locked && <LockIcon className="size-3" />}
                {option.label}
              </RadioCardTitle>
              <RadioCardDescription className="text-caption">
                {option.description}
              </RadioCardDescription>
            </RadioCard>
            {option.locked && (
              <BusyButton
                size="sm"
                variant="secondary"
                aria-label={`Upgrade to use ${option.label}`}
                className="absolute start-2.5 bottom-2.5 h-6 font-sans"
                action={openPricingPage}
              >
                Upgrade
              </BusyButton>
            )}
          </div>
        ))}
      </RadioGroup>

      <div className="flex flex-col items-start gap-1.5">
        <div className="flex items-baseline gap-2">
          <span
            id={`${use}-effort-label`}
            className="text-small text-muted-foreground"
          >
            Effort
          </span>
          {recommended && (
            <span
              id={`${use}-effort-hint`}
              className="text-caption text-muted-foreground"
            >
              {recommended.label} is recommended
            </span>
          )}
        </div>
        <SegmentedControl
          size="sm"
          aria-labelledby={`${use}-effort-label`}
          aria-describedby={recommended ? `${use}-effort-hint` : undefined}
          value={current.effort}
          onValueChange={(value) => {
            const effort = effortOf(value);
            if (effort) choose({ effort });
          }}
          className="grid w-full grid-cols-3"
        >
          {EFFORT_OPTIONS.map((option, index) => (
            <SegmentedControlItem
              key={option.effort}
              value={option.effort}
              className={index === 1 ? "col-span-2 font-sans" : "font-sans"}
            >
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      {maxWarning && <p className="text-caption text-warning">{maxWarning}</p>}

      {state.saveFailed && (
        <p className="text-caption text-destructive">
          Could not save your choice. Try again.
        </p>
      )}
    </div>
  );
}

function LockIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function ChevronDownIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
