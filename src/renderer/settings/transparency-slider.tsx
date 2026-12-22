import { Slider } from "@whisper/ui/components/slider";
import { useState } from "react";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { TRANSPARENCY } from "@/shared/transparency";
import { SettingRow } from "./setting-row";

export function TransparencySlider() {
  const [transparency, setTransparency] = useState<number | null>(null);

  useMountEffect(() => {
    window.api.settings
      .getTransparency()
      .then(setTransparency)
      .catch((error: unknown) =>
        console.warn("[Settings] Failed to read the transparency:", error),
      );
  });

  const change = (next: number | readonly number[]) => {
    const value = typeof next === "number" ? next : next[0];
    if (value === undefined) return;
    setTransparency(value);
    window.api.settings
      .setTransparency({ transparency: value })
      .catch((error: unknown) =>
        console.warn("[Settings] Failed to save the transparency:", error),
      );
  };

  const shown = transparency ?? TRANSPARENCY.default;
  return (
    <SettingRow title="Transparency">
      {() => (
        <div className="flex w-36 shrink-0 items-center gap-2">
          <Slider
            aria-label="Transparency"
            value={shown}
            min={TRANSPARENCY.min}
            max={TRANSPARENCY.max}
            step={TRANSPARENCY.step}
            disabled={transparency === null}
            onValueChange={change}
            getAriaValueText={(formatted) => `${formatted}%`}
            className="flex-1"
          />
          <span
            aria-hidden
            className="w-9 text-end text-caption text-muted-foreground tabular-nums"
          >
            {shown}%
          </span>
        </div>
      )}
    </SettingRow>
  );
}
