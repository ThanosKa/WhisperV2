"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown, CircleAlert, X } from "lucide-react";
import { usePortalContainer } from "@proto/lib/portal-container";
import { cn } from "@proto/lib/cn";
import { Button } from "@proto/ui/button";
import { ScrollArea } from "@proto/ui/scroll-area";

const Combobox = ComboboxPrimitive.Root;

const ComboboxValue = ComboboxPrimitive.Value;

const fieldClass = cn(
  "flex w-full min-w-0 rounded-lg border border-transparent bg-secondary text-foreground shadow-field",
  "transition-[box-shadow]",
  "has-focus-visible:outline-1 has-focus-visible:outline-offset-0 has-focus-visible:outline-transparent has-focus-visible:ring-offset-1 has-focus-visible:ring-offset-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/20",
  "data-invalid:ring-1 data-invalid:ring-destructive has-[input[aria-invalid=true]]:ring-1 has-[input[aria-invalid=true]]:ring-destructive",
  "data-invalid:has-focus-visible:ring-offset-destructive data-invalid:has-focus-visible:ring-3 data-invalid:has-focus-visible:ring-destructive/20",
  "has-[input[aria-invalid=true]]:has-focus-visible:ring-offset-destructive has-[input[aria-invalid=true]]:has-focus-visible:ring-3 has-[input[aria-invalid=true]]:has-focus-visible:ring-destructive/20",
  "data-disabled:cursor-not-allowed data-disabled:opacity-50",
);

const inputClass =
  "min-w-0 flex-1 bg-transparent text-base text-ellipsis text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed sm:text-body";

const fieldButtonClass =
  "text-muted-foreground transition-[background-color,color] hover:not-data-disabled:text-foreground";

type ComboboxInputProps = Omit<ComboboxPrimitive.Input.Props, "className"> & {
  /** Classes for the field around the input, where the width goes. */
  className?: string;
  /** Shows the chevron button that opens the list. On by default. */
  showTrigger?: boolean;
  /** Shows a button that clears the value, while there is one. Off by default. */
  showClear?: boolean;
};

function ComboboxInput({
  className,
  showTrigger = true,
  showClear = false,
  ...props
}: ComboboxInputProps) {
  return (
    <ComboboxPrimitive.InputGroup
      data-slot="combobox-input-group"
      className={cn(fieldClass, "h-8.5 items-center gap-0.5 pe-1", className)}
    >
      <ComboboxPrimitive.Input
        data-slot="combobox-input"
        className={cn(inputClass, "h-full ps-3 pe-1")}
        {...props}
      />
      {showClear ? (
        <ComboboxPrimitive.Clear
          data-slot="combobox-clear"
          aria-label="Clear"
          render={
            <Button
              variant="item"
              size="icon-sm"
              className={fieldButtonClass}
            />
          }
        >
          <X aria-hidden />
        </ComboboxPrimitive.Clear>
      ) : null}
      {showTrigger ? (
        <ComboboxPrimitive.Trigger
          data-slot="combobox-trigger"
          aria-label="Show options"
          render={
            <Button
              variant="item"
              size="icon-sm"
              className={fieldButtonClass}
            />
          }
        >
          <ChevronsUpDown aria-hidden />
        </ComboboxPrimitive.Trigger>
      ) : null}
    </ComboboxPrimitive.InputGroup>
  );
}

type ComboboxChipsProps = Omit<
  ComboboxPrimitive.InputGroup.Props,
  "className"
> & { className?: string };

function ComboboxChips({ className, children, ...props }: ComboboxChipsProps) {
  return (
    <ComboboxPrimitive.InputGroup
      data-slot="combobox-chips"
      className={cn(fieldClass, "min-h-8.5 cursor-text", className)}
      {...props}
    >
      <ComboboxPrimitive.Chips className="flex min-w-0 flex-1 flex-wrap items-center gap-1 p-1.25">
        {children}
      </ComboboxPrimitive.Chips>
    </ComboboxPrimitive.InputGroup>
  );
}

type ComboboxChipProps = Omit<ComboboxPrimitive.Chip.Props, "className"> & {
  className?: string;
  /** Shows the × that removes the chip. On by default; off for a value people cannot remove. */
  showRemove?: boolean;
  /** Names the × for screen readers. Defaults to "Remove" and the chip's text. */
  removeLabel?: string;
  /** Marks a value that will not be accepted, such as a mistyped email: red, with an alert icon. */
  invalid?: boolean;
};

function ComboboxChip({
  className,
  children,
  showRemove = true,
  removeLabel,
  invalid = false,
  ...props
}: ComboboxChipProps) {
  const label = typeof children === "string" ? children : undefined;
  return (
    <ComboboxPrimitive.Chip
      data-slot="combobox-chip"
      data-invalid={invalid ? "" : undefined}
      className={cn(
        "group/chip inline-flex h-5.5 max-w-full min-w-0 cursor-default items-center gap-1 rounded-full border border-transparent bg-secondary ps-2 pe-2 text-caption font-medium text-secondary-foreground shadow-control select-none",
        "has-data-[slot=combobox-chip-remove]:pe-0.5 data-invalid:ps-1.5",
        "data-invalid:border-tint-red-border data-invalid:bg-tint-red data-invalid:text-tint-red-foreground data-invalid:shadow-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
      {...props}
    >
      {invalid ? <CircleAlert aria-hidden className="size-3 shrink-0" /> : null}
      <span className="min-w-0 truncate" title={label}>
        {children}
      </span>
      {invalid ? <span className="sr-only">, not valid</span> : null}
      {showRemove ? (
        <ComboboxPrimitive.ChipRemove
          data-slot="combobox-chip-remove"
          aria-label={removeLabel ?? (label ? `Remove ${label}` : "Remove")}
          className={cn(
            "relative flex size-4.5 shrink-0 items-center justify-center rounded-full text-muted-foreground [-webkit-tap-highlight-color:transparent]",
            "transition-[background-color,color] hover:not-data-disabled:bg-accent hover:not-data-disabled:text-foreground",
            "group-data-invalid/chip:text-tint-red-foreground group-data-invalid/chip:hover:not-data-disabled:text-tint-red-foreground",
            "after:absolute after:-inset-1 after:content-['']",
            "data-disabled:hidden",
          )}
        >
          <X aria-hidden className="size-3" />
        </ComboboxPrimitive.ChipRemove>
      ) : null}
    </ComboboxPrimitive.Chip>
  );
}

type ComboboxChipsInputProps = Omit<
  ComboboxPrimitive.Input.Props,
  "className"
> & { className?: string };

function ComboboxChipsInput({ className, ...props }: ComboboxChipsInputProps) {
  return (
    <ComboboxPrimitive.Input
      data-slot="combobox-chips-input"
      className={cn(inputClass, "h-5.5 min-w-12 px-1.75", className)}
      {...props}
    />
  );
}

type ComboboxContentProps = Omit<ComboboxPrimitive.Popup.Props, "className"> &
  Pick<
    ComboboxPrimitive.Positioner.Props,
    | "side"
    | "sideOffset"
    | "align"
    | "alignOffset"
    | "collisionPadding"
    | "anchor"
  > & {
    className?: string;
    /** The element the list renders into. Defaults to `document.body`. */
    container?: ComboboxPrimitive.Portal.Props["container"];
  };

function ComboboxContent({
  className,
  side = "bottom",
  sideOffset = 4,
  align = "start",
  alignOffset,
  collisionPadding = 16,
  anchor,
  container,
  ...props
}: ComboboxContentProps) {
  const portalFallback = usePortalContainer();
  return (
    <ComboboxPrimitive.Portal container={container ?? portalFallback}>
      <ComboboxPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        collisionPadding={collisionPadding}
        anchor={anchor}
        className="isolate z-50 outline-none"
      >
        <ComboboxPrimitive.Popup
          data-slot="combobox-content"
          className={cn(
            "flex max-h-[min(var(--available-height),20rem)] w-(--anchor-width) max-w-(--available-width) min-w-44 origin-(--transform-origin) flex-col overflow-hidden rounded-lg border border-transparent bg-popover text-body text-popover-foreground shadow-popover dark:scheme-dark",
            "transition-[opacity,scale] duration-base",
            "data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-fast",
            "motion-safe:data-starting-style:scale-[0.97] motion-safe:data-ending-style:scale-[0.97]",
            className,
          )}
          {...props}
        />
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

type ComboboxListProps = Omit<ComboboxPrimitive.List.Props, "className"> & {
  className?: string;
};

function ComboboxList({ className, ...props }: ComboboxListProps) {
  return (
    <ScrollArea
      data-slot="combobox-scroll-area"
      focusable={false}
      className="flex-[0_1_auto] rounded-none"
      viewportClassName="overscroll-contain scroll-py-1 [&>[data-slot=scroll-area-content]]:min-w-0!"
    >
      <ComboboxPrimitive.List
        data-slot="combobox-list"
        className={cn("p-1 data-empty:p-0", className)}
        {...props}
      />
    </ScrollArea>
  );
}

type ComboboxItemProps = Omit<ComboboxPrimitive.Item.Props, "className"> & {
  className?: string;
};

function ComboboxItem({ className, children, ...props }: ComboboxItemProps) {
  return (
    <ComboboxPrimitive.Item
      data-slot="combobox-item"
      className={cn(
        "relative flex min-h-7.5 cursor-default scroll-my-1 items-center gap-2 rounded-[calc(var(--radius-lg)-4px)] py-1.5 ps-2 pe-8 text-body outline-none select-none [-webkit-tap-highlight-color:transparent]",
        "transition-[background-color] duration-instant",
        "data-highlighted:bg-accent data-disabled:pointer-events-none data-disabled:opacity-50",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className,
      )}
      {...props}
    >
      <span className="min-w-0 flex-1 wrap-break-word">{children}</span>
      <ComboboxPrimitive.ItemIndicator className="absolute end-2 flex items-center">
        <Check aria-hidden className="size-3.5" />
      </ComboboxPrimitive.ItemIndicator>
    </ComboboxPrimitive.Item>
  );
}

type ComboboxEmptyProps = Omit<ComboboxPrimitive.Empty.Props, "className"> & {
  className?: string;
};

function ComboboxEmpty({ className, ...props }: ComboboxEmptyProps) {
  return (
    <ComboboxPrimitive.Empty
      data-slot="combobox-empty"
      className={cn(
        "px-3 text-center text-body wrap-anywhere text-muted-foreground not-empty:py-6",
        className,
      )}
      {...props}
    />
  );
}

type ComboboxGroupProps = Omit<ComboboxPrimitive.Group.Props, "className"> & {
  className?: string;
};

function ComboboxGroup({ className, ...props }: ComboboxGroupProps) {
  return (
    <ComboboxPrimitive.Group
      data-slot="combobox-group"
      className={cn("flex flex-col not-last:pb-1", className)}
      {...props}
    />
  );
}

type ComboboxGroupLabelProps = Omit<
  ComboboxPrimitive.GroupLabel.Props,
  "className"
> & { className?: string };

function ComboboxGroupLabel({ className, ...props }: ComboboxGroupLabelProps) {
  return (
    <ComboboxPrimitive.GroupLabel
      data-slot="combobox-group-label"
      className={cn(
        "px-2 pt-2 pb-1 text-caption font-medium text-muted-foreground select-none",
        className,
      )}
      {...props}
    />
  );
}

const ComboboxCollection = ComboboxPrimitive.Collection;

type ComboboxSeparatorProps = Omit<
  ComboboxPrimitive.Separator.Props,
  "className"
> & { className?: string };

function ComboboxSeparator({ className, ...props }: ComboboxSeparatorProps) {
  return (
    <ComboboxPrimitive.Separator
      data-slot="combobox-separator"
      className={cn("-mx-1 my-1 border-t border-border", className)}
      {...props}
    />
  );
}

export {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
  ComboboxValue,
  type ComboboxChipProps,
  type ComboboxChipsInputProps,
  type ComboboxChipsProps,
  type ComboboxContentProps,
  type ComboboxEmptyProps,
  type ComboboxGroupLabelProps,
  type ComboboxGroupProps,
  type ComboboxInputProps,
  type ComboboxItemProps,
  type ComboboxListProps,
  type ComboboxSeparatorProps,
};
