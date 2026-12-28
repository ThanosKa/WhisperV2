"use client";
import { useId, useState } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Badge } from "@whisper/ui/components/badge";
import { Button } from "@whisper/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@whisper/ui/components/field";
import {
  Meter,
  MeterBar,
  MeterLabel,
  MeterValue,
} from "@whisper/ui/components/meter";
import {
  RadioCard,
  RadioCardDescription,
  RadioCardTitle,
  RadioGroup,
} from "@whisper/ui/components/radio-group";
import { SettingsCard } from "@whisper/ui/components/settings";
import { Textarea } from "@whisper/ui/components/textarea";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Markdown } from "@/components/activity/markdown";
import { LoadingScreen } from "@/components/shared/loading-screen";
import { ErrorScreen } from "@/components/shared/error-screen";
import {
  roleText,
  usePresetEditor,
} from "@/components/personalize/use-preset-editor";
import { type PromptPreset } from "@/lib/api/types";
import { PERSONALIZATION_LIMIT } from "@desktop/shared/preset";

const PREVIEW_CHARS = 160;

const preview = (prompt: string) =>
  prompt.length > PREVIEW_CHARS
    ? `${prompt.slice(0, PREVIEW_CHARS).replace(/\s+\S*$/, "")}…`
    : prompt;

const numberFormat = new Intl.NumberFormat("en-US");

function PresetCard({ preset }: { preset: PromptPreset }) {
  return (
    <RadioCard
      value={preset.id}
      className="h-full not-data-checked:**:data-[slot=radio-card-mark]:border-radio-outline"
    >
      <RadioCardTitle title={preset.title} className="truncate">
        {preset.title}
      </RadioCardTitle>
      <RadioCardDescription className="line-clamp-3">
        {preview(preset.prompt)}
      </RadioCardDescription>
      {preset.append_text ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge variant="secondary">Customized</Badge>
        </div>
      ) : null}
    </RadioCard>
  );
}

function PresetPicker({
  presets,
  pickedId,
  onPick,
}: {
  presets: PromptPreset[];
  pickedId: string | null;
  onPick: (preset: PromptPreset) => void;
}) {
  if (presets.length === 0)
    return (
      <p className="rounded-2xl bg-card px-5 py-8 text-center text-body text-muted-foreground shadow-card">
        No presets found
      </p>
    );
  return (
    <div className="@container">
      <RadioGroup
        aria-label="Presets"
        value={pickedId ?? ""}
        onValueChange={(id) => {
          const preset = presets.find((p) => p.id === id);
          if (preset) onPick(preset);
        }}
        className="grid-cols-1 gap-3 @lg:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-5"
      >
        {presets.map((preset) => (
          <PresetCard key={preset.id} preset={preset} />
        ))}
      </RadioGroup>
    </div>
  );
}

function lengthTone(length: number) {
  if (length > PERSONALIZATION_LIMIT) return "destructive";
  if (length > PERSONALIZATION_LIMIT * 0.9) return "warning";
  return "primary";
}

function InstructionsCard({
  editor,
  preset,
  onReset,
}: {
  editor: ReturnType<typeof usePresetEditor>;
  preset: PromptPreset;
  onReset: () => void;
}) {
  const roleId = useId();
  const role = roleText(preset);
  return (
    <SettingsCard
      title={preset.title}
      description="Customize your instructions. Whisper adds them after the role."
      dirty={editor.canSave}
      state={editor.saving ? "saving" : "idle"}
      saveLabel="Save"
      onSave={() => void editor.save()}
      onReset={() => editor.setDraft("")}
    >
      <section aria-labelledby={roleId} className="flex flex-col gap-1.5">
        <h3 id={roleId} className="text-small text-muted-foreground">
          Role
        </h3>
        <div className="rounded-lg border border-transparent bg-muted px-3 py-2.5 text-small text-foreground shadow-inset">
          {role ? <Markdown content={role} /> : "No content yet"}
        </div>
      </section>

      <Field invalid={editor.overLimit}>
        <FieldLabel>Tell Whisper about you</FieldLabel>
        <Textarea
          value={editor.draft}
          placeholder="I sell booking software for hotels, €49/month, 14-day free trial. Site: acme.com. Keep answers short, in Greek."
          aria-invalid={editor.overLimit || undefined}
          onValueChange={(value) => editor.setDraft(String(value))}
          className="min-h-32"
        />
        <FieldDescription>
          Who you are, what you sell, prices, names to spell right, and how you
          want answers.
        </FieldDescription>
      </Field>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Meter
          value={Math.min(editor.length, PERSONALIZATION_LIMIT)}
          max={PERSONALIZATION_LIMIT}
          tone={lengthTone(editor.length)}
          className="min-w-0 flex-1 basis-64"
        >
          <MeterLabel>Length</MeterLabel>
          <MeterValue>
            {() =>
              `${numberFormat.format(editor.length)}/${numberFormat.format(PERSONALIZATION_LIMIT)}`
            }
          </MeterValue>
          <MeterBar />
        </Meter>
        <Button
          type="button"
          variant="destructive"
          disabled={!editor.canReset}
          onClick={onReset}
        >
          <RotateCcw aria-hidden data-icon="inline-start" />
          Reset
        </Button>
      </div>
      <output className="-mt-2 flex items-start gap-1.5 text-small text-destructive empty:sr-only">
        {editor.overLimit ? (
          <>
            <AlertCircle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0">
              {numberFormat.format(editor.length - PERSONALIZATION_LIMIT)}{" "}
              characters over the limit.
            </span>
          </>
        ) : null}
      </output>
    </SettingsCard>
  );
}

export default function PersonalizePage() {
  const editor = usePresetEditor();
  const [confirmingReset, setConfirmingReset] = useState(false);

  switch (editor.load.kind) {
    case "loading":
      return <LoadingScreen />;
    case "failed":
      return (
        <ErrorScreen
          title="Could not load your presets."
          onRetry={editor.retry}
        />
      );
    case "loaded":
      break;
    default: {
      const _exhaustive: never = editor.load;
      return _exhaustive;
    }
  }

  const { presets } = editor.load;
  const { selected } = editor;

  return (
    <div className="min-h-full bg-background">
      <div className="flex w-full max-w-6xl flex-col gap-6 p-6">
        <header className="flex flex-col gap-1">
          <p className="text-caption text-muted-foreground">Personalize</p>
          <h1 className="text-title font-medium text-foreground">Presets</h1>
          <p className="text-small text-muted-foreground">
            Pick a preset, then add your own instructions on top of its role.
          </p>
        </header>

        <PresetPicker
          presets={presets}
          pickedId={selected?.id ?? null}
          onPick={editor.pick}
        />

        {selected ? (
          <InstructionsCard
            editor={editor}
            preset={selected}
            onReset={() => setConfirmingReset(true)}
          />
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmingReset}
        onOpenChange={setConfirmingReset}
        title="Reset to Original"
        description="This will remove all your custom instructions and reset back to the original prompt. Continue?"
        confirmLabel="Yes, Reset"
        cancelLabel="No, Keep"
        variant="destructive"
        loading={editor.saving}
        onConfirm={() =>
          void editor.reset().then(() => setConfirmingReset(false))
        }
      />
    </div>
  );
}
