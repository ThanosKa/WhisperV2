"use client";

import { useState } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { getPresets, updatePreset } from "@/lib/api/presets";
import { type PromptPreset } from "@/lib/api/types";
import { useToast } from "@/hooks/use-toast";
import { reportError } from "@/lib/report-error";

export default function PersonalizePage() {
  const [allPresets, setAllPresets] = useState<PromptPreset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<PromptPreset | null>(
    null,
  );
  const [showPresets, setShowPresets] = useState(true);
  const [savedContent, setSavedContent] = useState("");
  const [newContent, setNewContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const MAX_CHARS = 2000;
  const fullContent = savedContent + newContent;
  const isOverLimit = fullContent.length > MAX_CHARS;
  const canSave = newContent.trim() && !isOverLimit && !saving;

  const canReset = !!selectedPreset?.append_text && !saving;

  const selectPreset = (preset: PromptPreset) => {
    setSelectedPreset(preset);
    setSavedContent((preset.prompt || "") + (preset.append_text || ""));
    setNewContent("");
  };

  useMountEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const presetsData = await getPresets();
        setAllPresets(presetsData);
        if (presetsData.length > 0) {
          const firstPreset = presetsData[0];
          if (firstPreset) selectPreset(firstPreset);
        }
      } catch (error) {
        reportError({ context: "Failed to fetch presets", error });
      }
      setLoading(false);
    };
    void fetchData();
  });

  const handleSave = async () => {
    if (!canSave || !selectedPreset) return;

    try {
      setSaving(true);
      let updatedPreset: PromptPreset;
      if (selectedPreset.is_default === 1) {
        await updatePreset({
          id: selectedPreset.id,
          data: {
            title: selectedPreset.title,
            append_text: newContent,
          },
        });
        updatedPreset = { ...selectedPreset, append_text: newContent };
        setAllPresets((prev) =>
          prev.map((p) => (p.id === selectedPreset.id ? updatedPreset : p)),
        );
        setSelectedPreset(updatedPreset);
        setSavedContent(selectedPreset.prompt + newContent);
      } else {
        const updatedContent = savedContent + newContent;
        await updatePreset({
          id: selectedPreset.id,
          data: {
            title: selectedPreset.title,
            prompt: updatedContent,
            append_text: "",
          },
        });
        updatedPreset = {
          ...selectedPreset,
          prompt: updatedContent,
          append_text: "",
        };
        setAllPresets((prev) =>
          prev.map((p) => (p.id === selectedPreset.id ? updatedPreset : p)),
        );
        setSelectedPreset(updatedPreset);
        setSavedContent(updatedContent);
      }
      setNewContent("");
      toast({ title: "Saved" });
    } catch {
      toast({ title: "Error saving", variant: "destructive" });
    }
    setSaving(false);
  };

  const handleResetConfirm = async () => {
    if (!selectedPreset) return;

    try {
      setSaving(true);
      let updatedPreset: PromptPreset;
      if (selectedPreset.is_default === 1) {
        await updatePreset({
          id: selectedPreset.id,
          data: {
            title: selectedPreset.title,
            append_text: "",
          },
        });
        updatedPreset = { ...selectedPreset, append_text: "" };
        setAllPresets((prev) =>
          prev.map((p) => (p.id === selectedPreset.id ? updatedPreset : p)),
        );
        setSelectedPreset(updatedPreset);
        setSavedContent(selectedPreset.prompt);
      } else {
        await updatePreset({
          id: selectedPreset.id,
          data: {
            title: selectedPreset.title,
            prompt: "",
            append_text: "",
          },
        });
        updatedPreset = { ...selectedPreset, prompt: "", append_text: "" };
        setAllPresets((prev) =>
          prev.map((p) => (p.id === selectedPreset.id ? updatedPreset : p)),
        );
        setSelectedPreset(updatedPreset);
        setSavedContent("");
      }
      setNewContent("");
      toast({ title: "Reset complete" });
    } catch {
      toast({ title: "Error resetting", variant: "destructive" });
    }
    setSaving(false);
    setShowResetConfirm(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-ink-muted mx-auto"></div>
          <p className="mt-4 text-ink-muted">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-canvas">
      <div className="bg-surface border-b border-line px-8 pt-8 pb-6">
        <div className="flex justify-between items-start">
          <div>
            <p className="text-sm text-ink-subtle mb-2">Presets</p>
            <h1 className="text-3xl font-bold text-ink">
              {selectedPreset ? selectedPreset.title : "Personalize"}
            </h1>
            <p className="text-sm text-ink-subtle mt-1">
              {selectedPreset
                ? "Customize your instructions"
                : "Select a preset to customize"}
            </p>
          </div>
          <div className="flex gap-2 items-center">
            <div
              className={`text-sm px-2 py-1 rounded-full ${isOverLimit ? "bg-negative-wash text-negative" : "bg-info-wash text-info"}`}
            >
              {fullContent.length}/{MAX_CHARS}
            </div>
            <Button
              onClick={() => setShowResetConfirm(true)}
              disabled={!canReset}
              variant="outline"
              size="sm"
            >
              Reset
            </Button>
            <Button
              onClick={() => void handleSave()}
              disabled={!canSave}
              variant={canSave ? "default" : "secondary"}
            >
              {saving ? "Saving..." : canSave ? "Save" : "Saved"}
            </Button>
          </div>
        </div>
      </div>

      <div
        className={`bg-surface border-b border-line transition-all duration-300 ${showPresets ? "pb-6" : ""}`}
      >
        <div className="px-8 py-6">
          <div className="flex justify-between items-center mb-4">
            <Button
              onClick={() => setShowPresets(!showPresets)}
              variant="ghost"
              size="sm"
              className="flex items-center gap-2 text-ink-muted hover:text-ink-body"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${showPresets ? "rotate-180" : ""}`}
              />
              {showPresets ? "Hide Presets" : "Show Presets"}
            </Button>
          </div>

          {showPresets && (
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {allPresets.length === 0 ? (
                <div className="col-span-full text-center py-8 text-ink-subtle">
                  No presets found
                </div>
              ) : (
                allPresets.map((preset) => (
                  <button
                    type="button"
                    key={preset.id}
                    onClick={() => selectPreset(preset)}
                    className={`
                                            w-full text-left
                                            p-4 rounded-lg cursor-pointer transition-all duration-200 bg-surface
                                            h-48 flex flex-col shadow-xs hover:shadow-md relative
                                            ${
                                              selectedPreset?.id === preset.id
                                                ? "border-2 border-info-accent shadow-md"
                                                : "border border-line hover:border-line-strong"
                                            }
                                        `}
                  >
                    {preset.is_default === 1 && (
                      <div className="absolute top-2 right-2 bg-caution-tint text-caution-ink text-xs px-2 py-1 rounded-full">
                        Default
                      </div>
                    )}
                    <h3 className="font-semibold text-ink mb-3 text-center text-sm truncate">
                      {preset.title}
                    </h3>
                    <p className="text-xs text-ink-muted leading-relaxed flex-1 overflow-hidden line-clamp-3">
                      {preset.prompt.substring(0, 100) +
                        (preset.prompt.length > 100 ? "..." : "")}
                    </p>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col bg-surface">
        <div className="px-8 py-6 border-b border-line">
          <div className="mb-2 text-sm text-ink-muted">Role</div>
        </div>
        <div className="flex-1 px-8 pb-6 overflow-hidden">
          <div className="h-full rounded-lg border border-line shadow-xs overflow-hidden flex flex-col">
            <div className="bg-canvas p-6 border-b border-line min-h-[40%] max-h-[60%] overflow-y-auto">
              <div className="text-ink-secondary leading-relaxed whitespace-pre-wrap font-mono text-sm">
                {savedContent || "No content yet"}
              </div>
            </div>

            <div className="flex-1 relative">
              <textarea
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                className={`w-full h-full p-6 text-sm text-ink border-0 resize-none focus:outline-hidden focus:ring-1 focus:ring-line-strong focus:border-transparent bg-surface font-mono leading-relaxed ${
                  isOverLimit ? "text-negative-ink" : ""
                }`}
                placeholder="Add your custom instructions here..."
              />
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showResetConfirm}
        onOpenChange={setShowResetConfirm}
        title="Reset to Original"
        description="This will remove all your custom instructions and reset back to the original prompt. Continue?"
        confirmLabel={saving ? "Resetting..." : "Yes, Reset"}
        cancelLabel="No, Keep"
        variant="destructive"
        loading={saving}
        onConfirm={() => void handleResetConfirm()}
      />
    </div>
  );
}
