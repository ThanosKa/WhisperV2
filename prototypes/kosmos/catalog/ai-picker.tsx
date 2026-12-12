// Whisper's model and effort picker on Kosmos parts. Mirrors src/renderer/shared/ai-picker.tsx:
// a chip ("Sonnet 5.5 · Medium", title "Model and effort") that opens an inline panel, not a menu.
// The panel lists the four models with their texts (two columns in Ask, one in Settings), locks
// Fable and Opus on the free plan with an "Upgrade" button, and offers the five efforts. Once a
// chat has started, the chip locks: "Start a new chat to change the model".
import { useState } from "react";
import { aiModels, efforts, effortLabels, maxEffortWarning, type Effort } from "@proto/fake/content";
import { cn } from "@proto/lib/cn";
import { Button } from "@proto/ui/button";
import { ModelSelectButton, ModelSelectEffort } from "@proto/ui/model-select";
import { RadioCard, RadioCardDescription, RadioCardTitle, RadioGroup } from "@proto/ui/radio-group";
import { LockIcon } from "./whisper-icons";

export type Plan = "free" | "pro";
export type AiChoice = { model: string; effort: Effort };

const lockedReason = "Start a new chat to change the model";

export function useAiChoice(initial: AiChoice = { model: "sonnet", effort: "medium" }) {
  return useState<AiChoice>(initial);
}

export function modelName(id: string) {
  return aiModels.find((m) => m.value === id)?.label ?? id;
}

export function AiChoiceChip({
  choice,
  open,
  locked,
  onToggle,
}: {
  choice: AiChoice;
  open: boolean;
  locked?: boolean;
  onToggle: () => void;
}) {
  const model = aiModels.find((m) => m.value === choice.model);
  return (
    <ModelSelectButton
      size="sm"
      variant="secondary"
      model={model ? { id: model.value, name: model.label } : undefined}
      effort={choice.effort}
      aria-expanded={locked ? undefined : open}
      aria-disabled={locked || undefined}
      data-popup-open={open && !locked ? "" : undefined}
      lockedReason={locked ? lockedReason : undefined}
      lockIcon={<LockIcon className="size-3" />}
      title={locked ? lockedReason : "Model and effort"}
      onClick={locked ? undefined : onToggle}
      className="h-6 shrink-0 text-caption aria-disabled:cursor-default aria-disabled:opacity-60"
    />
  );
}

export function AiChoicePanel({
  choice,
  onChoose,
  plan,
  columns,
  label = "Model",
  saveFailed,
  onUpgrade,
}: {
  choice: AiChoice;
  onChoose: (next: AiChoice) => void;
  plan: Plan;
  columns: 1 | 2;
  label?: string;
  saveFailed?: boolean;
  /** The real button opens the pricing page. */
  onUpgrade?: () => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <RadioGroup
        aria-label={label}
        value={choice.model}
        onValueChange={(model) => onChoose({ ...choice, model })}
        className={cn("gap-1.5", columns === 2 ? "grid-cols-2" : "grid-cols-1")}
      >
        {aiModels.map((m) => {
          const locked = plan === "free" && !m.free;
          return (
            // The Upgrade button sits beside the card, not in it: a locked radio disables what it holds.
            <div key={m.value} className="relative flex">
              <RadioCard value={m.value} disabled={locked} className={cn("flex-1 gap-2 p-2.5", locked && "pb-10")}>
                <RadioCardTitle className="flex items-center gap-1 text-small">
                  {locked ? <LockIcon className="size-3" /> : null}
                  {m.label}
                </RadioCardTitle>
                <RadioCardDescription className="text-caption">{m.description}</RadioCardDescription>
              </RadioCard>
              {locked ? (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Upgrade to use ${m.label}`}
                  className="absolute start-2.5 bottom-2.5 h-6"
                  onClick={onUpgrade}
                >
                  Upgrade
                </Button>
              ) : null}
            </div>
          );
        })}
      </RadioGroup>
      <ModelSelectEffort
        efforts={[...efforts]}
        labels={effortLabels}
        value={choice.effort}
        onValueChange={(effort) => onChoose({ ...choice, effort: effort as Effort })}
        // One pill track wraps into ragged rows at 240px, so the narrow panel lays the five out on
        // a 3-column grid: Low and Medium (Recommended) on top, High, Extra, Max below.
        className={cn(
          "flex-col items-start gap-1.5",
          columns === 1
            ? "[&_[data-slot=segmented-control]]:grid [&_[data-slot=segmented-control]]:w-full [&_[data-slot=segmented-control]]:grid-cols-3 [&_[data-slot=segmented-control-item]:nth-child(2_of_[data-slot=segmented-control-item])]:col-span-2"
            : "[&_[role=radiogroup]]:flex-wrap",
        )}
      />
      {choice.effort === "max" ? <p className="text-caption text-warning">{maxEffortWarning}</p> : null}
      {saveFailed ? <p className="text-caption text-destructive">Could not save your choice. Try again.</p> : null}
    </div>
  );
}
