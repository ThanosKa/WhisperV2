"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { LoadingScreen } from "@/components/shared/loading-screen";
import { TryAgain } from "@/components/shared/try-again";
import {
  INSTRUCTIONS_LIMIT,
  roleText,
  usePresetEditor,
} from "@/components/personalize/use-preset-editor";
import { type PromptPreset } from "@/lib/api/types";

const PREVIEW_CHARS = 100;

const preview = (prompt: string) =>
  prompt.length > PREVIEW_CHARS
    ? `${prompt.slice(0, PREVIEW_CHARS)}...`
    : prompt;

function PresetCard({
  preset,
  picked,
  onPick,
}: {
  preset: PromptPreset;
  picked: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className={`w-full text-left p-4 rounded-lg cursor-pointer transition-all duration-200 bg-surface h-48 flex flex-col shadow-xs hover:shadow-md ${
        picked
          ? "border-2 border-info-accent shadow-md"
          : "border border-line hover:border-line-strong"
      }`}
    >
      <h3 className="font-semibold text-ink mb-3 text-center text-sm truncate">
        {preset.title}
      </h3>
      <p className="text-xs text-ink-muted leading-relaxed flex-1 overflow-hidden line-clamp-3">
        {preview(preset.prompt)}
      </p>
    </button>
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
  const [shown, setShown] = useState(true);
  return (
    <div
      className={`bg-surface border-b border-line transition-all duration-300 ${shown ? "pb-6" : ""}`}
    >
      <div className="px-8 py-6">
        <div className="flex justify-between items-center mb-4">
          <Button
            onClick={() => setShown((was) => !was)}
            variant="ghost"
            size="sm"
            className="flex items-center gap-2 text-ink-muted hover:text-ink-body"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${shown ? "rotate-180" : ""}`}
            />
            {shown ? "Hide Presets" : "Show Presets"}
          </Button>
        </div>
        {shown && (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {presets.length === 0 ? (
              <div className="col-span-full text-center py-8 text-ink-subtle">
                No presets found
              </div>
            ) : (
              presets.map((preset) => (
                <PresetCard
                  key={preset.id}
                  preset={preset}
                  picked={preset.id === pickedId}
                  onPick={() => onPick(preset)}
                />
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function RoleEditor({
  role,
  draft,
  onDraftChange,
  overLimit,
}: {
  role: string;
  draft: string;
  onDraftChange: (draft: string) => void;
  overLimit: boolean;
}) {
  return (
    <div className="flex-1 flex flex-col bg-surface">
      <div className="px-8 py-6 border-b border-line">
        <div className="mb-2 text-sm text-ink-muted">Role</div>
      </div>
      <div className="flex-1 px-8 pb-6 overflow-hidden">
        <div className="h-full rounded-lg border border-line shadow-xs overflow-hidden flex flex-col">
          <div className="bg-canvas p-6 border-b border-line min-h-[40%] max-h-[60%] overflow-y-auto">
            <div className="text-ink-secondary leading-relaxed whitespace-pre-wrap font-mono text-sm">
              {role || "No content yet"}
            </div>
          </div>
          <textarea
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            className={`flex-1 w-full p-6 text-sm text-ink border-0 resize-none focus:outline-hidden focus:ring-1 focus:ring-line-strong focus:border-transparent bg-surface font-mono leading-relaxed ${
              overLimit ? "text-negative-ink" : ""
            }`}
            placeholder="Add your custom instructions here..."
          />
        </div>
      </div>
    </div>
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
        <div className="min-h-screen bg-canvas flex items-center justify-center">
          <TryAgain
            message="Could not load your presets."
            onRetry={editor.retry}
          />
        </div>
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
    <div className="flex flex-col h-full bg-canvas">
      <div className="bg-surface border-b border-line px-8 pt-8 pb-6">
        <div className="flex justify-between items-start">
          <div>
            <p className="text-sm text-ink-subtle mb-2">Presets</p>
            <h1 className="text-3xl font-bold text-ink">
              {selected?.title ?? "Personalize"}
            </h1>
            <p className="text-sm text-ink-subtle mt-1">
              {selected
                ? "Customize your instructions"
                : "Select a preset to customize"}
            </p>
          </div>
          <div className="flex gap-2 items-center">
            <div
              className={`text-sm px-2 py-1 rounded-full ${editor.overLimit ? "bg-negative-wash text-negative" : "bg-info-wash text-info"}`}
            >
              {editor.length}/{INSTRUCTIONS_LIMIT}
            </div>
            <Button
              onClick={() => setConfirmingReset(true)}
              disabled={!editor.canReset}
              variant="outline"
              size="sm"
            >
              Reset
            </Button>
            <Button
              onClick={() => void editor.save()}
              disabled={!editor.canSave}
              variant={editor.canSave ? "default" : "secondary"}
            >
              {editor.saving ? "Saving..." : editor.canSave ? "Save" : "Saved"}
            </Button>
          </div>
        </div>
      </div>

      <PresetPicker
        presets={presets}
        pickedId={selected?.id ?? null}
        onPick={editor.pick}
      />
      <RoleEditor
        role={selected ? roleText(selected) : ""}
        draft={editor.draft}
        onDraftChange={editor.setDraft}
        overLimit={editor.overLimit}
      />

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
