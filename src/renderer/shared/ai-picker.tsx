import { useState } from "react";
import { askFailureNotice } from "@/renderer/shared/agent-failure";
import { openPricing } from "@/renderer/shared/external-links";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { AiChoice } from "@/shared/agent-contract";
import {
  EFFORT_OPTIONS,
  applyChanged,
  applyLoaded,
  applySaved,
  choiceLabel,
  loadingPicker,
  modelOptions,
  pickChoice,
  type AiUse,
  type PickerState,
} from "./ai-picker-state";

export type AiPicker = {
  state: PickerState;
  choose: (choice: Partial<AiChoice>) => void;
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

  return { state, choose };
}

const CHIP =
  "plain-button focus-ring flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-old-sm border border-white-a15 bg-white-a5 px-2 font-sans text-old-caption font-medium whitespace-nowrap text-white-a90 transition-[background-color] duration-(--transition-duration-old-fast) ease-css hover:bg-old-border aria-disabled:cursor-default aria-disabled:text-white-a50 aria-disabled:hover:bg-white-a5";

export function AiChoiceButton({
  picker,
  use,
  open,
  locked,
  onToggle,
}: {
  picker: AiPicker;
  use: AiUse;
  open: boolean;
  locked: boolean;
  onToggle: () => void;
}) {
  const { state } = picker;
  if (state.kind !== "loaded") return null;
  return (
    <button
      type="button"
      className={CHIP}
      aria-expanded={open}
      aria-disabled={locked}
      title={
        locked ? "Start a new chat to change the model" : "Model and effort"
      }
      onClick={locked ? undefined : onToggle}
    >
      {locked && <LockIcon />}
      <span>{choiceLabel({ choice: state.settings[use] })}</span>
      {locked && (
        <span className="sr-only">, start a new chat to change the model</span>
      )}
      {!locked && <ChevronIcon open={open} />}
    </button>
  );
}

const OPTION =
  "relative flex w-full cursor-pointer items-start gap-2 rounded-xs border px-2 py-1.5 text-left transition-[background-color,border-color] duration-(--transition-duration-old-fast) ease-css has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-system-blue-a80";
const OPTION_PICKED = "border-system-blue-a60 bg-system-blue-a25";
const OPTION_IDLE =
  "border-white-a0 bg-white-a5 hover:border-old-border hover:bg-old-border";
const OPTION_LOCKED = "cursor-default border-white-a0 bg-white-a5";

const UPGRADE =
  "plain-button focus-ring relative shrink-0 cursor-pointer rounded-xs border border-old-border bg-white-a5 px-1.5 py-0.5 text-label font-semibold text-old-foreground transition-[background-color] duration-(--transition-duration-old-fast) ease-css hover:bg-old-border";

const EFFORT =
  "cursor-pointer rounded-xs border px-2 py-1 text-label font-medium whitespace-nowrap text-old-foreground transition-[background-color,border-color] duration-(--transition-duration-old-fast) ease-css has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-system-blue-a80";

export function AiChoicePanel({
  picker,
  use,
  columns,
}: {
  picker: AiPicker;
  use: AiUse;
  columns: 1 | 2;
}) {
  const { state, choose } = picker;
  if (state.kind === "loading") return null;
  if (state.kind === "failed")
    return (
      <p className="m-0 text-old-caption text-white-a70">
        {askFailureNotice(state.code).text}
      </p>
    );

  const current = state.settings[use];
  const maxWarning = EFFORT_OPTIONS.find(
    (option) => option.effort === current.effort,
  )?.warning;

  return (
    <div className="flex flex-col gap-2 font-sans">
      <div
        role="radiogroup"
        aria-label="Model"
        className={`grid gap-1 ${columns === 2 ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {modelOptions({ settings: state.settings }).map((option) => {
          const picked = option.model === current.model;
          return (
            <div
              key={option.model}
              className={`${OPTION} ${option.locked ? OPTION_LOCKED : picked ? OPTION_PICKED : OPTION_IDLE}`}
            >
              <input
                type="radio"
                name={`${use}-model`}
                aria-label={option.label}
                aria-describedby={`${use}-${option.model}-description`}
                className={`absolute inset-0 m-0 size-full appearance-none rounded-xs outline-none ${option.locked ? "cursor-default" : "cursor-pointer"}`}
                checked={picked}
                disabled={option.locked}
                onChange={() => choose({ model: option.model })}
              />
              <span className="pointer-events-none flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  className={`flex items-center gap-1 text-old-caption font-medium ${option.locked ? "text-white-a50" : "text-old-foreground"}`}
                >
                  {option.locked && <LockIcon />}
                  {option.label}
                </span>
                <span
                  id={`${use}-${option.model}-description`}
                  className="text-label leading-[1.35] text-white-a70"
                >
                  {option.description}
                </span>
              </span>
              {option.locked && (
                <button
                  type="button"
                  className={UPGRADE}
                  aria-label={`Upgrade to use ${option.label}`}
                  onClick={openPricing}
                >
                  Upgrade
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-label font-medium text-white-a70">Effort</span>
        <div
          role="radiogroup"
          aria-label="Effort"
          className="flex flex-wrap gap-1"
        >
          {EFFORT_OPTIONS.map((option) => {
            const picked = option.effort === current.effort;
            return (
              <label
                key={option.effort}
                className={`${EFFORT} ${picked ? OPTION_PICKED : OPTION_IDLE}`}
              >
                <input
                  type="radio"
                  name={`${use}-effort`}
                  className="sr-only"
                  checked={picked}
                  onChange={() => choose({ effort: option.effort })}
                />
                {option.label}
              </label>
            );
          })}
        </div>
        {maxWarning && (
          <p className="m-0 text-label text-old-warning">{maxWarning}</p>
        )}
      </div>

      {state.saveFailed && (
        <p className="m-0 text-label text-old-destructive">
          Could not save your choice. Try again.
        </p>
      )}
    </div>
  );
}

function LockIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="size-3 shrink-0"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={`size-3 shrink-0 transition-transform duration-(--transition-duration-old-fast) ease-css ${open ? "rotate-180" : ""}`}
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
