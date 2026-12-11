"use client";

import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CornerDownLeft,
  LoaderCircle,
  Search,
} from "lucide-react";
import type * as React from "react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";
import { Button } from "@/app/prototypes/kosmos/_kosmos/ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogPortal,
  DialogTitle,
  DialogViewport,
} from "@/app/prototypes/kosmos/_kosmos/ui/dialog";
import { Kbd, KbdGroup } from "@/app/prototypes/kosmos/_kosmos/ui/kbd";
import { ScrollArea } from "@/app/prototypes/kosmos/_kosmos/ui/scroll-area";

type Entries<Item> = NonNullable<
  AutocompletePrimitive.Root.Props<Item>["items"]
>;

const isFlatList = <Item,>(items: Entries<Item>): items is readonly Item[] =>
  !items.some(
    (entry) => typeof entry === "object" && entry !== null && "items" in entry,
  );

type CommandProps<Item> = AutocompletePrimitive.Root.Props<Item> & {
  className?: string;
  children?: React.ReactNode;
};

function Command<Item>({
  className,
  children,
  open = true,
  inline = true,
  autoHighlight = "always",
  keepHighlight = true,
  ...props
}: CommandProps<Item>) {
  const content = (
    <div
      data-slot="command"
      className={cn(
        "flex min-h-0 w-full flex-col overflow-hidden rounded-xl border border-transparent bg-popover text-body text-popover-foreground shadow-popover",
        "in-data-[slot=command-dialog]:rounded-none in-data-[slot=command-dialog]:border-0 in-data-[slot=command-dialog]:bg-transparent in-data-[slot=command-dialog]:shadow-none",
        className,
      )}
    >
      {children}
    </div>
  );
  const { items, ...rest } = props;

  if (items === undefined || isFlatList(items)) {
    return (
      <AutocompletePrimitive.Root<Item>
        open={open}
        inline={inline}
        autoHighlight={autoHighlight}
        keepHighlight={keepHighlight}
        items={items}
        {...rest}
      >
        {content}
      </AutocompletePrimitive.Root>
    );
  }
  return (
    <AutocompletePrimitive.Root
      open={open}
      inline={inline}
      autoHighlight={autoHighlight}
      keepHighlight={keepHighlight}
      items={items}
      {...rest}
    >
      {content}
    </AutocompletePrimitive.Root>
  );
}

type CommandDialogProps = Omit<
  React.ComponentProps<typeof Dialog>,
  "children"
> &
  Pick<
    React.ComponentProps<typeof DialogPopup>,
    "initialFocus" | "finalFocus"
  > & {
    /** Names the palette for screen readers. Not shown. */
    title?: string;
    /** Describes the palette for screen readers. Not shown. */
    description?: string;
    /** The element the palette renders into. Defaults to `document.body`. */
    container?: React.ComponentProps<typeof DialogPortal>["container"];
    className?: string;
    children?: React.ReactNode;
  };

function CommandDialog({
  title = "Command palette",
  description = "Search for a command to run.",
  container,
  className,
  initialFocus,
  finalFocus,
  children,
  ...props
}: CommandDialogProps) {
  return (
    <Dialog {...props}>
      <DialogPortal container={container}>
        <DialogBackdrop className="transition-none" />
        <DialogViewport className="items-start pt-0 [container-type:size]">
          <DialogPopup
            data-slot="command-dialog"
            initialFocus={initialFocus}
            finalFocus={finalFocus}
            className={cn(
              "mt-[12cqh] max-h-[min(30rem,88cqh)] max-w-[36rem] overflow-hidden shadow-popover transition-none sm:mt-[15cqh] sm:max-h-[min(30rem,85cqh)]",
              className,
            )}
          >
            <DialogTitle className="sr-only">{title}</DialogTitle>
            <DialogDescription className="sr-only">
              {description}
            </DialogDescription>
            {children}
            <DialogClose tabIndex={-1} className="sr-only">
              Close
            </DialogClose>
          </DialogPopup>
        </DialogViewport>
      </DialogPortal>
    </Dialog>
  );
}

function CommandInput({
  className,
  ...props
}: AutocompletePrimitive.Input.Props) {
  return (
    <AutocompletePrimitive.InputGroup
      data-slot="command-input-group"
      className="flex shrink-0 cursor-text items-center gap-2 border-b border-border px-3"
    >
      <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <AutocompletePrimitive.Input
        data-slot="command-input"
        aria-label="Search commands"
        className={cn(
          "h-11 w-full min-w-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-body",
          className,
        )}
        {...props}
      />
    </AutocompletePrimitive.InputGroup>
  );
}

function CommandList({
  className,
  ...props
}: AutocompletePrimitive.List.Props) {
  return (
    <ScrollArea
      data-slot="command-scroll-area"
      focusable={false}
      className="flex-[0_1_auto] rounded-none"
      viewportClassName="max-h-80 overscroll-contain scroll-py-1 [&>[data-slot=scroll-area-content]]:min-w-0!"
    >
      <AutocompletePrimitive.List
        data-slot="command-list"
        aria-label="Commands"
        className={cn("p-1 data-empty:p-0", className)}
        {...props}
      />
    </ScrollArea>
  );
}

function CommandEmpty({
  className,
  ...props
}: AutocompletePrimitive.Empty.Props) {
  return (
    <AutocompletePrimitive.Empty
      data-slot="command-empty"
      className={cn(
        "px-4 text-center text-body wrap-anywhere text-muted-foreground not-empty:py-10",
        className,
      )}
      {...props}
    />
  );
}

function CommandGroup({
  className,
  ...props
}: AutocompletePrimitive.Group.Props) {
  return (
    <AutocompletePrimitive.Group
      data-slot="command-group"
      className={cn("not-last:pb-1", className)}
      {...props}
    />
  );
}

function CommandGroupLabel({
  className,
  ...props
}: AutocompletePrimitive.GroupLabel.Props) {
  return (
    <AutocompletePrimitive.GroupLabel
      data-slot="command-group-label"
      className={cn(
        "px-2 pt-2 pb-1 text-caption font-medium text-muted-foreground select-none",
        className,
      )}
      {...props}
    />
  );
}

const CommandCollection = AutocompletePrimitive.Collection;

function CommandItem({
  className,
  ...props
}: AutocompletePrimitive.Item.Props) {
  return (
    <AutocompletePrimitive.Item
      data-slot="command-item"
      className={cn(
        "flex min-h-9 cursor-default scroll-my-1 items-center gap-2 rounded-[calc(var(--radius-lg)-4px)] px-2 py-1.5 text-body outline-none select-none [-webkit-tap-highlight-color:transparent]",
        "transition-[background-color] duration-instant",
        "data-highlighted:bg-accent data-disabled:pointer-events-none data-disabled:opacity-50",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CommandItemText({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-item-text"
      className={cn("flex min-w-0 flex-1 flex-col gap-0.5", className)}
      {...props}
    />
  );
}

function CommandDescription({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-description"
      title={typeof props.children === "string" ? props.children : undefined}
      className={cn(
        "truncate text-small font-normal text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CommandLoading({
  className,
  children = "Searching…",
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="command-loading"
      role="status"
      className={cn(
        "flex items-center justify-center gap-2 px-4 py-10 text-body text-muted-foreground",
        className,
      )}
      {...props}
    >
      <LoaderCircle
        aria-hidden
        className="size-4 motion-safe:animate-spin motion-reduce:animate-pulse"
      />
      {children}
    </div>
  );
}

function CommandBack({
  title,
  onBack,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  title: string;
  onBack: () => void;
}) {
  return (
    <div
      data-slot="command-back"
      className={cn("flex shrink-0 items-center gap-1.5 px-2 pt-2", className)}
      {...props}
    >
      <Button variant="ghost" size="icon-sm" aria-label="Back" onClick={onBack}>
        <ArrowLeft aria-hidden />
      </Button>
      <span className="text-caption font-medium text-muted-foreground">
        {title}
      </span>
    </div>
  );
}

function CommandSeparator({
  className,
  ...props
}: AutocompletePrimitive.Separator.Props) {
  return (
    <AutocompletePrimitive.Separator
      data-slot="command-separator"
      className={cn("-mx-1 my-1 border-t border-border", className)}
      {...props}
    />
  );
}

function CommandShortcut({
  className,
  ...props
}: React.ComponentProps<typeof KbdGroup>) {
  return (
    <KbdGroup
      data-slot="command-shortcut"
      className={cn("ms-auto ps-4", className)}
      {...props}
    />
  );
}

function CommandFooter({
  className,
  children,
  back = false,
  ...props
}: React.ComponentProps<"div"> & { back?: boolean }) {
  return (
    <div
      data-slot="command-footer"
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-3 py-2 text-caption text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <span className="flex items-center gap-1.5">
            <KbdGroup>
              <Kbd>
                <ArrowUp role="img" aria-label="Up arrow" />
              </Kbd>
              <Kbd>
                <ArrowDown role="img" aria-label="Down arrow" />
              </Kbd>
            </KbdGroup>
            Move
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>
              <CornerDownLeft role="img" aria-label="Enter" />
            </Kbd>
            Run
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Esc</Kbd>
            {back ? "Back" : "Close"}
          </span>
        </>
      )}
    </div>
  );
}

export {
  Command,
  CommandBack,
  CommandCollection,
  CommandDescription,
  CommandDialog,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemText,
  CommandList,
  CommandLoading,
  CommandSeparator,
  CommandShortcut,
  type CommandDialogProps,
  type CommandProps,
};
