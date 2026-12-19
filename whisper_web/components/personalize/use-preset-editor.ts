import { useState } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { toast } from "@/hooks/use-toast";
import { getPresets, updatePreset } from "@/lib/api/presets";
import { type PromptPreset } from "@/lib/api/types";
import { reportError } from "@/lib/report-error";
import { PERSONALIZATION_LIMIT } from "@desktop/shared/preset";

export type PresetsLoad =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "loaded"; presets: PromptPreset[] };

const joinInstructions = (parts: readonly string[]) =>
  parts
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" ");

export const roleText = (preset: PromptPreset) =>
  joinInstructions([preset.prompt, preset.append_text]);

export function usePresetEditor() {
  const [load, setLoad] = useState<PresetsLoad>({ kind: "loading" });
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const presets = load.kind === "loaded" ? load.presets : [];
  const selected =
    presets.find((preset) => preset.id === pickedId) ?? presets[0] ?? null;
  const length = joinInstructions([
    selected ? roleText(selected) : "",
    draft,
  ]).length;
  const overLimit = length > PERSONALIZATION_LIMIT;

  const read = () => {
    setLoad({ kind: "loading" });
    getPresets()
      .then((loaded) => setLoad({ kind: "loaded", presets: loaded }))
      .catch((error: unknown) => {
        reportError({ context: "Failed to load presets", error });
        setLoad({ kind: "failed" });
      });
  };

  useMountEffect(read);

  const pick = (preset: PromptPreset) => {
    setPickedId(preset.id);
    setDraft("");
  };

  const storeAppendText = async ({
    preset,
    appendText,
  }: {
    preset: PromptPreset;
    appendText: string;
  }) => {
    setSaving(true);
    try {
      await updatePreset({ id: preset.id, data: { append_text: appendText } });
      setLoad({
        kind: "loaded",
        presets: presets.map((p) =>
          p.id === preset.id ? { ...p, append_text: appendText } : p,
        ),
      });
      setDraft("");
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!selected || !draft.trim() || overLimit) return;
    const saved = await storeAppendText({
      preset: selected,
      appendText: joinInstructions([selected.append_text, draft]),
    });
    toast(
      saved
        ? { title: "Saved" }
        : { title: "Could not save your instructions", variant: "error" },
    );
  };

  const reset = async () => {
    if (!selected) return;
    const saved = await storeAppendText({ preset: selected, appendText: "" });
    toast(
      saved
        ? { title: "Reset complete" }
        : {
            title: "Could not reset your instructions",
            variant: "error",
          },
    );
  };

  return {
    load,
    retry: read,
    selected,
    pick,
    draft,
    setDraft,
    length,
    overLimit,
    saving,
    canSave: !!draft.trim() && !overLimit && !saving,
    canReset: !!selected?.append_text && !saving,
    save,
    reset,
  };
}
