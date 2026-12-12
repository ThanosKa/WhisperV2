// The Transparency slider: how much of the window's dark background the glass mixes in.
// Used in the Settings window and in the catalog's desktop column; both drive glass.ts.
import { setGlassOpacity, glassOpacity, useGlassOpacity } from "@proto/glass";
import { cn } from "@proto/lib/cn";
import { Slider, SliderLabel, SliderValue } from "@proto/ui/slider";

export function TransparencySlider({ className }: { className?: string }) {
  const value = useGlassOpacity();
  return (
    <div data-slot="transparency" className={cn("flex flex-col gap-0.5", className)}>
      <Slider
        value={value}
        min={glassOpacity.min}
        max={glassOpacity.max}
        step={glassOpacity.step}
        onValueChange={(next) => setGlassOpacity(Array.isArray(next) ? (next[0] ?? value) : next)}
        getAriaValueText={(_, v) => `${v}% tint${v === glassOpacity.today ? ", today's look" : ""}`}
        className="gap-0"
      >
        <div className="flex items-baseline justify-between px-0.5">
          <SliderLabel className="text-caption">Διαφάνεια / Transparency</SliderLabel>
          <SliderValue className="text-caption text-muted-foreground">
            {(_, values) => `${values[0]}%`}
          </SliderValue>
        </div>
      </Slider>
      <div aria-hidden className="flex justify-between px-0.5 text-[11px] text-muted-foreground">
        <span>Clear</span>
        <span>Today 55</span>
        <span>Solid</span>
      </div>
    </div>
  );
}
