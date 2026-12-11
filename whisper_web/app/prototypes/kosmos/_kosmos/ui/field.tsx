"use client";

import { Field as FieldPrimitive } from "@base-ui/react/field";
import { cva, type VariantProps } from "class-variance-authority";
import { CircleAlert } from "lucide-react";
import * as React from "react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";

const topAligned = [
  "has-[>[data-slot=field-content]]:items-start has-[>[data-slot=checkbox]]:items-start has-[>[data-slot=radio-group-item]]:items-start has-[>[data-slot=switch]]:items-start",
  "*:data-[slot=checkbox]:mt-0.5 *:data-[slot=radio-group-item]:mt-0.5 *:data-[slot=switch]:mt-px",
];

const fieldVariants = cva("flex min-w-0", {
  variants: {
    orientation: {
      vertical:
        "flex-col gap-1.5 *:data-[slot=field-label]:text-small *:data-[slot=field-label]:text-muted-foreground",
      horizontal: ["flex-row items-center gap-3", topAligned],
    },
  },
  defaultVariants: { orientation: "vertical" },
});

type FieldOrientation = NonNullable<
  VariantProps<typeof fieldVariants>["orientation"]
>;

type FieldProps = Omit<FieldPrimitive.Root.Props, "className"> & {
  className?: string;
  /** `horizontal` puts the control beside a `FieldContent` that holds the label, description and error. */
  orientation?: FieldOrientation;
};

const FieldInvalidContext = React.createContext(false);

function Field({
  className,
  orientation = "vertical",
  invalid,
  children,
  ...props
}: FieldProps) {
  return (
    <FieldPrimitive.Root
      data-slot="field"
      data-orientation={orientation}
      invalid={invalid}
      className={cn(fieldVariants({ orientation }), className)}
      {...props}
    >
      <FieldInvalidContext value={invalid === true}>
        {children}
      </FieldInvalidContext>
    </FieldPrimitive.Root>
  );
}

type FieldItemProps = Omit<FieldPrimitive.Item.Props, "className"> & {
  className?: string;
};

function FieldItem({ className, ...props }: FieldItemProps) {
  return (
    <FieldPrimitive.Item
      data-slot="field-item"
      className={cn("flex min-w-0 items-center gap-3", topAligned, className)}
      {...props}
    />
  );
}

function FieldContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-content"
      className={cn("flex min-w-0 flex-1 flex-col gap-0.5", className)}
      {...props}
    />
  );
}

type FieldLabelProps = Omit<FieldPrimitive.Label.Props, "className"> & {
  className?: string;
};

function FieldLabel({ className, ...props }: FieldLabelProps) {
  return (
    <FieldPrimitive.Label
      data-slot="field-label"
      className={cn(
        "w-fit text-body font-medium text-foreground data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

type FieldDescriptionProps = Omit<
  FieldPrimitive.Description.Props,
  "className"
> & { className?: string };

function FieldDescription({ className, ...props }: FieldDescriptionProps) {
  return (
    <FieldPrimitive.Description
      data-slot="field-description"
      className={cn(
        "text-small text-muted-foreground data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

type FieldErrorProps = Omit<
  FieldPrimitive.Error.Props,
  "className" | "render"
> & { className?: string };

function FieldError({ className, match, ...props }: FieldErrorProps) {
  const invalid = React.use(FieldInvalidContext);
  const hasMessage =
    props.children != null && props.children !== false && props.children !== "";
  return (
    <FieldPrimitive.Error
      data-slot="field-error"
      match={match ?? (invalid && hasMessage ? true : undefined)}
      className={cn(
        "flex items-start gap-1.5 text-small text-tint-red-foreground",
        className,
      )}
      render={(errorProps) => (
        <div {...errorProps}>
          <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <div className="min-w-0 [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-0.5">
            {errorProps.children}
          </div>
        </div>
      )}
      {...props}
    />
  );
}

export {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldItem,
  FieldLabel,
  fieldVariants,
  type FieldDescriptionProps,
  type FieldErrorProps,
  type FieldItemProps,
  type FieldLabelProps,
  type FieldOrientation,
  type FieldProps,
};
