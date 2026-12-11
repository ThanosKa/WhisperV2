"use client";

import { CircleAlert, RotateCcw } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import {
  SettingsCard,
  type SettingsSaveState,
} from "../_kosmos/components/settings";
import { Badge } from "../_kosmos/ui/badge";
import { Button } from "../_kosmos/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../_kosmos/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "../_kosmos/ui/field";
import { Meter, MeterBar, MeterLabel, MeterValue } from "../_kosmos/ui/meter";
import {
  RadioCard,
  RadioCardDescription,
  RadioCardTitle,
  RadioGroup,
} from "../_kosmos/ui/radio-group";
import { Textarea } from "../_kosmos/ui/textarea";
import {
  DEFAULT_ROLE_PRESET_ID,
  INSTRUCTIONS_LIMIT,
  rolePresets,
  type RolePreset,
} from "../whisper/data";
import { presetTitle, useWhisper } from "../whisper/store";

const numberFormat = new Intl.NumberFormat("en-US");

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export function PersonalizeScreen() {
  const { state } = useWhisper();
  const [selectedId, setSelectedId] = React.useState(state.activePresetId);
  // Unsaved text per preset, so switching presets keeps what was typed.
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const selected =
    rolePresets.find((preset) => preset.id === selectedId) ?? rolePresets[0]!;
  const saved = state.instructions[selected.id] ?? "";

  return (
    <div className="flex w-full max-w-6xl flex-col gap-6 p-6">
      <header className="flex flex-col gap-1">
        <p className="text-caption text-muted-foreground">Personalize</p>
        <h1 className="text-title font-medium">Presets</h1>
        <p className="text-small text-muted-foreground">
          Pick the role Whisper listens with, then add your own instructions on
          top of it.
        </p>
      </header>

      <div className="@container">
        <RadioGroup
          aria-label="Presets"
          value={selected.id}
          onValueChange={setSelectedId}
          className="grid-cols-1 gap-3 @lg:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-5"
        >
          {rolePresets.map((preset) => (
            <PresetCard
              key={preset.id}
              preset={preset}
              active={preset.id === state.activePresetId}
              customized={Boolean(state.instructions[preset.id])}
            />
          ))}
        </RadioGroup>
      </div>

      <InstructionsCard
        key={selected.id}
        preset={selected}
        saved={saved}
        draft={drafts[selected.id] ?? saved}
        onDraftChange={(text) =>
          setDrafts((current) => ({ ...current, [selected.id]: text }))
        }
        onDraftClear={() =>
          setDrafts(({ [selected.id]: _cleared, ...rest }) => rest)
        }
      />
    </div>
  );
}

function PresetCard({
  preset,
  active,
  customized,
}: {
  preset: RolePreset;
  active: boolean;
  customized: boolean;
}) {
  const summary = preset.prompt.split("\n")[0] ?? preset.prompt;
  const isDefault = preset.id === DEFAULT_ROLE_PRESET_ID;
  return (
    <RadioCard value={preset.id} className="h-full">
      <RadioCardTitle title={preset.title} className="truncate">
        {preset.title}
      </RadioCardTitle>
      <RadioCardDescription title={summary} className="line-clamp-3">
        {summary}
      </RadioCardDescription>
      {isDefault || active || customized ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {active ? <Badge variant="success">Active</Badge> : null}
          {isDefault ? <Badge variant="gray">Default</Badge> : null}
          {customized ? <Badge variant="secondary">Customized</Badge> : null}
        </div>
      ) : null}
    </RadioCard>
  );
}

function InstructionsCard({
  preset,
  saved,
  draft,
  onDraftChange,
  onDraftClear,
}: {
  preset: RolePreset;
  saved: string;
  draft: string;
  onDraftChange: (text: string) => void;
  onDraftClear: () => void;
}) {
  const { state, saveInstructions, resetInstructions, activatePreset } =
    useWhisper();
  const [saveState, setSaveState] = React.useState<SettingsSaveState>("idle");
  const [error, setError] = React.useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const textareaId = React.useId();

  const length = preset.prompt.length + draft.length;
  const overLimit = length > INSTRUCTIONS_LIMIT;
  const dirty = draft !== saved;
  const active = state.activePresetId === preset.id;

  async function save() {
    if (!dirty || saveState === "saving") return;
    if (overLimit) {
      setSaveState("error");
      setError(
        `The role and your instructions run past ${numberFormat.format(INSTRUCTIONS_LIMIT)} characters. Shorten your instructions, then save again.`,
      );
      return;
    }
    const text = draft;
    setSaveState("saving");
    setError(null);
    await wait(600);
    saveInstructions(preset.id, text);
    onDraftClear();
    setSaveState("saved");
    toast.success("Saved");
  }

  function confirmReset() {
    resetInstructions(preset.id);
    onDraftClear();
    setSaveState("idle");
    setError(null);
    setConfirmOpen(false);
    toast.success("Reset complete");
  }

  return (
    <SettingsCard
      title={preset.title}
      description="Customize your instructions. Whisper adds them after the role."
      dirty={dirty}
      state={saveState}
      error={error}
      saveLabel="Save"
      onSave={() => void save()}
      onReset={() => {
        onDraftClear();
        setSaveState("idle");
        setError(null);
      }}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 basis-56 text-small text-muted-foreground">
          {active
            ? "Whisper listens with this preset."
            : `Whisper listens with ${presetTitle(state.activePresetId)}.`}
        </p>
        {active ? (
          <Badge variant="success">Active</Badge>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              activatePreset(preset.id);
              toast.success(`Whisper now listens with ${preset.title}`);
            }}
          >
            Use this preset
          </Button>
        )}
      </div>

      <section
        aria-labelledby={`${textareaId}-role`}
        className="flex flex-col gap-1.5"
      >
        <h3
          id={`${textareaId}-role`}
          className="text-small text-muted-foreground"
        >
          Role
        </h3>
        <p className="rounded-lg border border-transparent bg-muted px-3 py-2.5 text-small whitespace-pre-wrap text-foreground shadow-inset">
          {preset.prompt}
        </p>
      </section>

      <Field invalid={overLimit}>
        <FieldLabel>Your instructions</FieldLabel>
        <Textarea
          id={textareaId}
          value={draft}
          placeholder="Add your custom instructions here..."
          aria-invalid={overLimit || undefined}
          onValueChange={(value) => {
            onDraftChange(String(value));
            if (saveState !== "saving") {
              setSaveState("idle");
              setError(null);
            }
          }}
          className="min-h-32"
        />
        <FieldDescription>
          For example: “Keep answers under three sentences” or “Answer in
          Greek”.
        </FieldDescription>
      </Field>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Meter
          value={Math.min(length, INSTRUCTIONS_LIMIT)}
          max={INSTRUCTIONS_LIMIT}
          tone={
            overLimit
              ? "destructive"
              : length > INSTRUCTIONS_LIMIT * 0.9
                ? "warning"
                : "primary"
          }
          className="min-w-0 flex-1 basis-64"
        >
          <MeterLabel>Length</MeterLabel>
          <MeterValue>
            {() =>
              `${numberFormat.format(length)}/${numberFormat.format(INSTRUCTIONS_LIMIT)}`
            }
          </MeterValue>
          <MeterBar />
        </Meter>
        <Button
          type="button"
          variant="destructive"
          disabled={!saved}
          focusableWhenDisabled
          onClick={() => setConfirmOpen(true)}
        >
          <RotateCcw aria-hidden data-icon="inline-start" />
          Reset
        </Button>
      </div>
      <p
        role="status"
        className="-mt-2 flex items-start gap-1.5 text-small text-tint-red-foreground empty:sr-only"
      >
        {overLimit ? (
          <>
            <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0">
              {numberFormat.format(length - INSTRUCTIONS_LIMIT)} characters over
              the limit.
            </span>
          </>
        ) : null}
      </p>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-[28rem]">
          <DialogHeader>
            <DialogTitle>Reset to Original</DialogTitle>
            <DialogDescription>
              This will remove all your custom instructions for {preset.title}{" "}
              and reset back to the original prompt. Continue?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="secondary" />}>
              No, Keep
            </DialogClose>
            <Button type="button" variant="destructive" onClick={confirmReset}>
              Yes, Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsCard>
  );
}
