"use client";

import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import * as React from "react";
import { cn } from "@proto/lib/cn";

type SliderProps = Omit<SliderPrimitive.Root.Props, "className"> &
  Pick<SliderPrimitive.Thumb.Props, "getAriaLabel" | "getAriaValueText"> & {
    className?: string;
    /** Names the thumb of a slider with no visible label. A range slider names each thumb with `getAriaLabel`. */
    "aria-label"?: string;
  };

function Slider({
  className,
  children,
  value,
  defaultValue,
  min = 0,
  max = 100,
  getAriaLabel,
  getAriaValueText,
  "aria-label": ariaLabel,
  ...props
}: SliderProps) {
  const values = React.useMemo(() => {
    const current = value ?? defaultValue ?? min;
    return typeof current === "number" ? [current] : current;
  }, [value, defaultValue, min]);

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      value={value}
      defaultValue={defaultValue}
      min={min}
      max={max}
      thumbAlignment="edge"
      className={cn(
        "group/slider flex w-full flex-col gap-1 data-disabled:opacity-50",
        "data-[orientation=vertical]:h-full data-[orientation=vertical]:w-auto data-[orientation=vertical]:items-center",
        className,
      )}
      {...props}
    >
      {children}
      <SliderPrimitive.Control
        data-slot="slider-control"
        className={cn(
          "relative flex w-full touch-none items-center py-2.25 select-none data-disabled:cursor-not-allowed",
          "data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-40 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col data-[orientation=vertical]:px-2.25 data-[orientation=vertical]:py-0",
        )}
      >
        <SliderPrimitive.Track
          data-slot="slider-track"
          className={cn(
            "relative h-1.5 w-full grow rounded-full border border-transparent bg-muted shadow-inset",
            "data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5",
          )}
        >
          <SliderPrimitive.Indicator
            data-slot="slider-indicator"
            className="rounded-full bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
          />
          {values.map((_, index) => (
            <SliderPrimitive.Thumb
              key={index}
              index={index}
              data-slot="slider-thumb"
              aria-label={values.length === 1 ? ariaLabel : undefined}
              getAriaLabel={getAriaLabel}
              getAriaValueText={getAriaValueText}
              className={cn(
                "block size-4 rounded-full border border-transparent bg-thumb shadow-thumb",
                "after:absolute after:-inset-1.5 after:rounded-full",
                "transition-[box-shadow]",
                "group-hover/slider:not-data-disabled:ring-4 group-hover/slider:not-data-disabled:ring-foreground/10 data-dragging:ring-4 data-dragging:ring-foreground/10",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                "data-invalid:ring-1 data-invalid:ring-destructive",
                "data-disabled:cursor-not-allowed",
              )}
            />
          ))}
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

type SliderLabelProps = Omit<SliderPrimitive.Label.Props, "className"> & {
  className?: string;
};

function SliderLabel({ className, ...props }: SliderLabelProps) {
  return (
    <SliderPrimitive.Label
      data-slot="slider-label"
      className={cn(
        "w-fit text-small font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

type SliderValueProps = Omit<SliderPrimitive.Value.Props, "className"> & {
  className?: string;
};

function SliderValue({ className, ...props }: SliderValueProps) {
  return (
    <SliderPrimitive.Value
      data-slot="slider-value"
      className={cn("text-small text-foreground tabular-nums", className)}
      {...props}
    />
  );
}

export {
  Slider,
  SliderLabel,
  SliderValue,
  type SliderLabelProps,
  type SliderProps,
  type SliderValueProps,
};
