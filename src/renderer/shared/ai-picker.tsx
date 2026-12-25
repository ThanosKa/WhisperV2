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
import { useEffectEvent, useRef, useState } from "react";
import { modelsFailureText } from "@/renderer/shared/agent-failure";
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
import type { PanelFit } from "@/shared/ipc-channels";
import {
  CLOSED_MENU,
  EFFORT_OPTIONS,
  MENU_GAP,
  applyChanged,
  applyLoaded,
  applySaved,
  effortLabel,
  loadingPicker,
  menuPlacement,
  modelOptions,
  pickChoice,
  shownChoice,
  type AiUse,
  type PickerState,
} from "./ai-picker-state";

export type AiPicker = {
  state: PickerState;
  choose: (choice: Partial<AiChoice>) => Promise<boolean>;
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

  const choose = async (choice: Partial<AiChoice>): Promise<boolean> => {
    if (state.kind !== "loaded") return false;
    const before = state.settings;
    const pick = pickChoice({ settings: before, use, choice });
    if (pick.kind === "locked") {
      openPricing();
      return false;
    }
    if (pick.kind === "unchanged") return true;
    setState({ kind: "loaded", settings: pick.settings, saveFailed: false });
    try {
      const result = await window.api.settings.setAi(pick.change);
      setState(applySaved({ before, result }));
      return result.kind === "loaded";
    } catch {
      setState({ kind: "loaded", settings: before, saveFailed: true });
      return false;
    }
  };

  const retry = () => {
    setState(loadingPicker);
    void load();
  };

  return { state, choose, retry };
}

type MenuProps = {
  picker: AiPicker;
  use: AiUse;
  chatChoice?: AiChoice | undefined;
  onModelSaved?: (model: AiModelId) => void;
  makeRoom: (room: { menuRoom: number }) => Promise<PanelFit>;
  onOpenChange?: (open: boolean) => void;
};

export function AiChoiceMenu(menu: MenuProps) {
  const { picker, use, chatChoice } = menu;
  const { state, retry } = picker;
  const choice = shownChoice({ state, use, chatChoice });
  if (choice === undefined && state.kind === "failed")
    return (
      <Button
        variant="ghost"
        size="sm"
        title={`${modelsFailureText({ use, code: state.code })} Click to try again.`}
        className="min-w-0 gap-1.5 font-sans text-muted-foreground"
        onClick={retry}
      >
        <RotateCw aria-hidden className="size-3" />
        Model unavailable
      </Button>
    );
  if (choice === undefined) return null;
  return <ChoiceMenu {...menu} choice={choice} />;
}

function ChoiceMenu({
  picker,
  use,
  choice,
  chatChoice,
  onModelSaved,
  makeRoom,
  onOpenChange,
}: MenuProps & { choice: AiChoice }) {
  const { state, choose } = picker;
  const trigger = useRef<HTMLButtonElement>(null);
  const wantsOpen = useRef(false);
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState(CLOSED_MENU);
  const [effortOpen, setEffortOpen] = useState(false);

  const pickModel = async (model: AiModelId) => {
    const saved = await choose({ model });
    if (saved) onModelSaved?.(model);
  };

  const show = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  const openMenu = async () => {
    const button = trigger.current;
    if (button === null) return;
    const tallest = await makeRoom({ menuRoom: 0 }).then(
      (fit) => fit.tallest,
      () => window.innerHeight,
    );
    if (!wantsOpen.current) return;
    const next = menuPlacement({
      trigger: button.getBoundingClientRect(),
      tallest,
    });
    setPlacement(next);
    show(true);
    if (next.menuRoom > 0)
      makeRoom({ menuRoom: next.menuRoom }).catch(() => undefined);
  };

  const toggleMenu = (next: boolean) => {
    wantsOpen.current = next;
    if (next) return void openMenu();
    show(false);
    makeRoom({ menuRoom: 0 }).catch(() => undefined);
  };

  const closeWithTheMenu = useEffectEvent(() => {
    if (wantsOpen.current) toggleMenu(false);
  });
  useMountEffect(() => () => closeWithTheMenu());

  return (
    <DropdownMenu open={open} onOpenChange={toggleMenu}>
      <DropdownMenuTrigger
        ref={trigger}
        render={
          <Button
            variant="ghost"
            size="sm"
            title="Model and effort"
            className="min-w-0 gap-1.5 font-sans data-popup-open:bg-accent"
          />
        }
      >
        <span className="truncate text-foreground">
          {AI_MODELS[choice.model].label}
        </span>
        <span className="text-muted-foreground">
          {effortLabel({ effort: choice.effort })}
        </span>
        <ChevronDown aria-hidden className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={placement.side}
        sideOffset={MENU_GAP}
        collisionAvoidance={{ side: "none" }}
        style={{ maxHeight: placement.maxHeight }}
        className="w-80 font-sans"
      >
        {state.kind === "failed" && (
          <p className="m-0 px-2 py-1.5 text-caption text-muted-foreground">
            {modelsFailureText({ use, code: state.code })}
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
              value={choice.model}
              onValueChange={(value: string) => {
                const model = modelOf(value);
                if (model) void pickModel(model);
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
            {chatChoice !== undefined && (
              <p className="m-0 px-2 pt-1 pb-1.5 text-caption text-muted-foreground">
                The chat goes on with the model you choose. Its next answer may
                use more Credits.
              </p>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuSub open={effortOpen} onOpenChange={setEffortOpen}>
              <DropdownMenuSubTrigger className="[&>svg:last-child]:ms-0">
                Effort
                <span className="ms-auto text-muted-foreground">
                  {effortLabel({ effort: choice.effort })}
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
                  value={choice.effort}
                  onValueChange={(value: string) => {
                    const effort = effortOf(value);
                    if (effort) void choose({ effort });
                  }}
                >
                  {EFFORT_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem
                      key={option.effort}
                      value={option.effort}
                      onClick={() => setEffortOpen(false)}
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
