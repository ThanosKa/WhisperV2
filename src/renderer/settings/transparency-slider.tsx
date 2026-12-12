import {
  Slider,
  SliderLabel,
  SliderValue,
} from "@whisper/ui/components/slider";
import { useState } from "react";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { TRANSPARENCY } from "@/shared/transparency";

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

  return (
    <div className="flex flex-col py-2">
      <Slider
        value={transparency ?? TRANSPARENCY.default}
        min={TRANSPARENCY.min}
        max={TRANSPARENCY.max}
        step={TRANSPARENCY.step}
        disabled={transparency === null}
        onValueChange={change}
        getAriaValueText={(formatted) => `${formatted}%`}
        className="gap-0"
      >
        <div className="flex items-baseline justify-between">
          <SliderLabel className="text-caption font-medium text-foreground">
            Transparency
          </SliderLabel>
          <SliderValue className="text-caption text-muted-foreground">
            {(_, values) => `${values[0]}%`}
          </SliderValue>
        </div>
      </Slider>
      <div
        aria-hidden
        className="flex justify-between text-caption text-muted-foreground"
      >
        <span>Solid</span>
        <span>Clear</span>
      </div>
    </div>
  );
}
