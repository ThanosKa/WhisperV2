import { Field as FieldPrimitive } from "@base-ui/react/field";
import type * as React from "react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";

type TextareaProps = Omit<React.ComponentProps<"textarea">, "className"> & {
  className?: string;
  /** Called with the new text on every change. */
  onValueChange?: FieldPrimitive.Control.Props["onValueChange"];
};

function Textarea({
  className,
  value,
  defaultValue,
  disabled,
  name,
  id,
  onValueChange,
  ...props
}: TextareaProps) {
  return (
    <FieldPrimitive.Control
      data-slot="textarea"
      value={value}
      defaultValue={defaultValue}
      disabled={disabled}
      name={name}
      id={id}
      onValueChange={onValueChange}
      className={cn(
        "field-sizing-content min-h-20 w-full min-w-0 rounded-lg border border-transparent bg-secondary px-3 py-2 text-base text-foreground shadow-field sm:text-body",
        "dark:scheme-dark",
        "transition-[box-shadow]",
        "placeholder:text-muted-foreground",
        "focus-visible:outline-1 focus-visible:outline-offset-0 focus-visible:outline-transparent focus-visible:ring-offset-1 focus-visible:ring-offset-ring focus-visible:ring-3 focus-visible:ring-ring/20",
        "data-invalid:ring-1 data-invalid:ring-destructive aria-invalid:ring-1 aria-invalid:ring-destructive",
        "data-invalid:focus-visible:ring-offset-destructive data-invalid:focus-visible:ring-3 data-invalid:focus-visible:ring-destructive/20 aria-invalid:focus-visible:ring-offset-destructive aria-invalid:focus-visible:ring-3 aria-invalid:focus-visible:ring-destructive/20",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      render={<textarea {...props} />}
    />
  );
}

export { Textarea, type TextareaProps };
