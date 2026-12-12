"use client";

import { Check, AlertCircle, Loader2 } from "lucide-react";
import * as React from "react";
import { cn } from "@whisper/ui/lib/cn";
import { Button } from "@whisper/ui/components/button";

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
type SettingsSaveState = "idle" | "saving" | "saved" | "error";

const cardSurface =
  "flex min-w-0 flex-col rounded-2xl border border-transparent bg-card text-card-foreground shadow-card";

const spinner = "motion-safe:animate-spin motion-reduce:animate-pulse";

type SettingsCardProps = Omit<
  React.ComponentProps<"form">,
  "title" | "onSubmit" | "onReset"
> & {
  title: React.ReactNode;
  description?: React.ReactNode | undefined;
  dirty: boolean;
  state?: SettingsSaveState | undefined;
  error?: string | null | undefined;
  onSave: () => void;
  onReset: () => void;
  saveLabel?: string | undefined;
  headingLevel?: HeadingLevel | undefined;
};

function SettingsCard({
  title,
  description,
  dirty,
  state = "idle",
  error,
  onSave,
  onReset,
  saveLabel = "Save changes",
  headingLevel = 2,
  className,
  children,
  ...props
}: SettingsCardProps) {
  const titleId = React.useId();
  const Heading = `h${headingLevel}` as const;
  const saving = state === "saving";
  return (
    <form
      data-slot="settings-card"
      noValidate
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
      className={cn(cardSurface, className)}
      {...props}
    >
      <div className="flex flex-col gap-1 px-5 pt-5">
        <Heading id={titleId} className="text-title text-balance">
          {title}
        </Heading>
        {description ? (
          <p className="text-small text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <fieldset
        disabled={saving}
        className="flex min-w-0 flex-col gap-4 px-5 py-5"
      >
        {children}
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border px-5 py-3">
        <output className="flex min-w-0 flex-1 basis-40 items-center gap-1.5 text-small text-muted-foreground">
          {state === "error" ? (
            <>
              <AlertCircle
                aria-hidden
                className="size-3.5 shrink-0 text-destructive"
              />
              <span className="min-w-0 text-foreground">{error}</span>
            </>
          ) : saving ? (
            "Saving"
          ) : dirty ? (
            "Unsaved changes"
          ) : state === "saved" ? (
            <>
              <Check aria-hidden className="size-3.5 shrink-0 text-success" />
              Changes saved
            </>
          ) : null}
        </output>
        <div className="ms-auto flex items-center gap-2">
          {dirty && !saving ? (
            <Button
              type="button"
              variant="ghost"
              onClick={(event) => {
                event.currentTarget.parentElement
                  ?.querySelector<HTMLElement>('[type="submit"]')
                  ?.focus();
                onReset();
              }}
            >
              Discard
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            disabled={!dirty || saving}
            focusableWhenDisabled
          >
            {saving ? (
              <Loader2
                aria-hidden
                data-icon="inline-start"
                className={spinner}
              />
            ) : null}
            {saving ? "Saving" : saveLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}

export { SettingsCard, type SettingsCardProps, type SettingsSaveState };
