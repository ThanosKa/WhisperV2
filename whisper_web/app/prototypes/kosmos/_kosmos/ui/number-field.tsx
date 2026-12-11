"use client";

import { NumberField as NumberFieldPrimitive } from "@base-ui/react/number-field";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/app/prototypes/kosmos/_kosmos/ui/button";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";

type NumberFieldProps = Omit<
  NumberFieldPrimitive.Root.Props,
  "className" | "children"
> &
  Pick<
    NumberFieldPrimitive.Input.Props,
    "placeholder" | "aria-label" | "aria-labelledby"
  > & {
    /** Classes for the field itself: its width (`w-40` by default) or a toolbar height (`h-7.5`). */
    className?: string;
  };

const stepper = [
  "size-auto aspect-square h-full touch-manipulation rounded-md text-muted-foreground transition-[background-color,color]",
  "hover:not-data-disabled:text-foreground active:not-data-disabled:bg-accent active:not-data-disabled:text-foreground",
  "data-readonly:pointer-events-none data-readonly:opacity-50",
  "group-data-disabled/number-field:opacity-100",
].join(" ");

function NumberField({
  className,
  placeholder,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: NumberFieldProps) {
  const accessibleNameProps = {
    ...(ariaLabel !== undefined && { "aria-label": ariaLabel }),
    ...(ariaLabelledBy !== undefined && { "aria-labelledby": ariaLabelledBy }),
  };
  return (
    <NumberFieldPrimitive.Root
      data-slot="number-field"
      className="flex min-w-0"
      {...props}
    >
      <NumberFieldPrimitive.Group
        data-slot="number-field-group"
        className={cn(
          "group/number-field flex h-8.5 w-40 min-w-0 items-stretch rounded-lg border border-transparent bg-secondary p-0.5 text-foreground shadow-field",
          "transition-[box-shadow]",
          "has-focus-visible:outline-1 has-focus-visible:outline-offset-0 has-focus-visible:outline-transparent has-focus-visible:ring-offset-1 has-focus-visible:ring-offset-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/20",
          "data-invalid:ring-1 data-invalid:ring-destructive",
          "data-invalid:has-focus-visible:ring-offset-destructive data-invalid:has-focus-visible:ring-3 data-invalid:has-focus-visible:ring-destructive/20",
          "data-disabled:cursor-not-allowed data-disabled:opacity-50",
          className,
        )}
      >
        <NumberFieldPrimitive.Decrement
          data-slot="number-field-decrement"
          render={<Button variant="item" size="icon-sm" className={stepper} />}
        >
          <Minus aria-hidden className="size-3.5" />
        </NumberFieldPrimitive.Decrement>
        <NumberFieldPrimitive.Input
          data-slot="number-field-input"
          placeholder={placeholder}
          {...accessibleNameProps}
          className={cn(
            "w-full min-w-0 flex-1 bg-transparent px-1 text-center text-base text-foreground tabular-nums outline-none sm:text-body",
            "placeholder:text-muted-foreground",
            "disabled:cursor-not-allowed",
          )}
        />
        <NumberFieldPrimitive.Increment
          data-slot="number-field-increment"
          render={<Button variant="item" size="icon-sm" className={stepper} />}
        >
          <Plus aria-hidden className="size-3.5" />
        </NumberFieldPrimitive.Increment>
      </NumberFieldPrimitive.Group>
    </NumberFieldPrimitive.Root>
  );
}

export { NumberField, type NumberFieldProps };
