"use client";

import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import { ChevronDown, ChevronUp } from "lucide-react";
import * as React from "react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";

type HeadingLevel = 2 | 3 | 4 | 5 | 6;

const HeadingLevelContext = React.createContext<HeadingLevel>(3);

type AccordionProps = AccordionPrimitive.Root.Props & {
  headingLevel?: HeadingLevel;
};

function Accordion({ className, headingLevel = 3, ...props }: AccordionProps) {
  return (
    <HeadingLevelContext.Provider value={headingLevel}>
      <AccordionPrimitive.Root
        data-slot="accordion"
        className={cn("flex w-full flex-col divide-y divide-border", className)}
        {...props}
      />
    </HeadingLevelContext.Provider>
  );
}

function AccordionItem({ className, ...props }: AccordionPrimitive.Item.Props) {
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      className={className}
      {...props}
    />
  );
}

function AccordionTrigger({
  className,
  children,
  ...props
}: AccordionPrimitive.Trigger.Props) {
  const Heading = `h${React.useContext(HeadingLevelContext)}` as const;
  return (
    <AccordionPrimitive.Header
      data-slot="accordion-header"
      render={<Heading />}
      className="flex py-1"
    >
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          "group/accordion-trigger flex min-h-10 flex-1 items-start justify-between gap-3 rounded-lg px-2 py-2.5 text-start text-body font-medium text-foreground [-webkit-tap-highlight-color:transparent]",
          "transition-[background-color] duration-instant hover:not-data-disabled:bg-accent active:not-data-disabled:bg-accent",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          "data-disabled:cursor-not-allowed data-disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {children}
        <span
          aria-hidden
          className="relative size-5 shrink-0 text-muted-foreground *:absolute *:inset-0.5 *:size-4"
        >
          <ChevronDown
            className={cn(
              "transition-[rotate,opacity] motion-safe:duration-slow motion-safe:ease-smooth-in-out",
              "motion-safe:group-data-panel-open/accordion-trigger:rotate-180",
              "motion-reduce:duration-0 motion-reduce:group-data-panel-open/accordion-trigger:opacity-0 motion-reduce:group-data-panel-open/accordion-trigger:duration-slow",
            )}
          />
          <ChevronUp className="opacity-0 transition-[opacity] duration-0 motion-reduce:group-data-panel-open/accordion-trigger:opacity-100 motion-reduce:group-data-panel-open/accordion-trigger:duration-slow" />
        </span>
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

function AccordionContent({
  className,
  children,
  ...props
}: AccordionPrimitive.Panel.Props) {
  return (
    <AccordionPrimitive.Panel
      data-slot="accordion-content"
      className={cn(
        "h-(--accordion-panel-height) overflow-hidden duration-slow",
        "motion-safe:transition-[height] motion-safe:ease-smooth-in-out motion-safe:data-ending-style:h-0 motion-safe:data-starting-style:h-0",
        "motion-reduce:transition-[opacity] motion-reduce:data-closed:h-0 motion-reduce:data-starting-style:opacity-0",
      )}
      {...props}
    >
      <div
        className={cn(
          "px-2 pb-3 text-body text-pretty text-muted-foreground",
          className,
        )}
      >
        {children}
      </div>
    </AccordionPrimitive.Panel>
  );
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
