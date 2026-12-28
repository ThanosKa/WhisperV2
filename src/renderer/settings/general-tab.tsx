import { Badge } from "@whisper/ui/components/badge";
import { Button } from "@whisper/ui/components/button";
import { Kbd, KbdGroup } from "@whisper/ui/components/kbd";
import { Separator } from "@whisper/ui/components/separator";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { useId } from "react";
import type { DisplayList } from "@/shared/ipc-types";
import { keyCaps, modifierCap, type KeybindAction } from "@/shared/keybinds";
import { ErrorReportsSwitch } from "./error-reports-switch";
import { SettingRow, SwitchRow } from "./setting-row";
import { StealthIcon } from "./stealth-icon";
import { TransparencySlider } from "./transparency-slider";

const SHORTCUT_NAMES = [
  { name: "Show / Hide", action: "toggleVisibility" },
  { name: "Ask Anything", action: "nextStep" },
] as const satisfies readonly { name: string; action: KeybindAction }[];

const MOVES = [
  { name: "Move left", direction: "left", Icon: ArrowLeft },
  { name: "Move up", direction: "up", Icon: ArrowUp },
  { name: "Move down", direction: "down", Icon: ArrowDown },
  { name: "Move right", direction: "right", Icon: ArrowRight },
] as const;

const isMac = navigator.userAgent.includes("Mac");

export function GeneralTab({
  stealth,
  onToggleStealth,
  displayList,
  onSelectDisplay,
}: {
  stealth: boolean | null;
  onToggleStealth: () => void;
  displayList: DisplayList;
  onSelectDisplay: (displayId: number) => void;
}) {
  return (
    <>
      <SwitchRow
        icon={<StealthIcon className="size-4 shrink-0" />}
        title="Stealth Mode"
        hint="Hides Whisper when you share your screen."
        checked={stealth}
        onToggle={onToggleStealth}
      />
      <ErrorReportsSwitch />
      <Separator className="my-2" />

      <TransparencySlider />
      <SettingRow title="Move windows">
        {({ titleId }) => (
          <fieldset
            aria-labelledby={titleId}
            className="flex shrink-0 items-center gap-1"
          >
            <Kbd>{modifierCap({ isMac })}</Kbd>
            {MOVES.map(({ name, direction, Icon }) => (
              <Button
                key={direction}
                size="icon-sm"
                variant="secondary"
                aria-label={name}
                onClick={() =>
                  void window.api.settings
                    .moveWindowStep({ direction })
                    .catch(() => undefined)
                }
              >
                <Icon aria-hidden />
              </Button>
            ))}
          </fieldset>
        )}
      </SettingRow>
      {displayList.displays.length > 1 && (
        <DisplayPicker displayList={displayList} onSelect={onSelectDisplay} />
      )}
      <Separator className="my-2" />

      <dl>
        {SHORTCUT_NAMES.map(({ name, action }) => (
          <div
            key={action}
            className="flex min-h-9 items-center justify-between gap-4 py-1.5"
          >
            <dt className="text-body font-medium">{name}</dt>
            <dd>
              <KbdGroup>
                {keyCaps({ actions: [action], isMac }).map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </KbdGroup>
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function DisplayPicker({
  displayList,
  onSelect,
}: {
  displayList: DisplayList;
  onSelect: (displayId: number) => void;
}) {
  const titleId = useId();
  return (
    <fieldset
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-0.5 py-1.5"
    >
      <span id={titleId} className="pb-1 text-body font-medium">
        Show Whisper on
      </span>
      {displayList.displays.map((display) => {
        const selected = displayList.currentDisplayId === display.id;
        return (
          <Button
            key={display.id}
            variant={selected ? "secondary" : "item"}
            aria-pressed={selected}
            className="h-auto min-h-7.5 w-full justify-between gap-2 py-1 text-start whitespace-normal"
            onClick={() => onSelect(display.id)}
          >
            <span className="min-w-0 wrap-anywhere">{display.name}</span>
            {selected && (
              <Badge variant="blue" className="shrink-0">
                Current
              </Badge>
            )}
          </Button>
        );
      })}
    </fieldset>
  );
}
