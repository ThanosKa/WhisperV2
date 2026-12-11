"use client";

import { Check, Copy, Eye, EyeOff } from "lucide-react";
import * as React from "react";
import { flushSync } from "react-dom";
import {
  type CopyResult,
  useCopy,
} from "@/app/prototypes/kosmos/_kosmos/hooks/use-copy";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";
import { maskSecret } from "@/app/prototypes/kosmos/_kosmos/lib/secret";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  type InputGroupInputProps,
} from "@/app/prototypes/kosmos/_kosmos/ui/input-group";

type CopyFieldProps = Omit<
  InputGroupInputProps,
  "value" | "defaultValue" | "onValueChange" | "readOnly" | "type" | "ref"
> & {
  /** The text it shows and copies, such as an API key, a webhook URL or an ID. */
  value: string;
  /** Hides the value behind 12 dots and its last four characters, with a button that shows it. Copy still copies the value. */
  secret?: boolean;
  /** Shows a secret at first, such as a key just created that people should save now. */
  defaultRevealed?: boolean;
  /** What the value is, in the names of its buttons and in what screen readers hear: "Copy API key", "API key copied". */
  label?: string;
};

const iconSwap = cn(
  "opacity-0 transition-[opacity,scale,filter] duration-fast data-visible:opacity-100 data-visible:duration-slow",
  "motion-safe:scale-25 motion-safe:blur-xs motion-safe:data-visible:scale-100 motion-safe:data-visible:blur-none",
);

function copyMessage({ result, label }: { result: CopyResult; label: string }) {
  if (result === "copied")
    return `${label.charAt(0).toUpperCase()}${label.slice(1)} copied`;
  if (result === "failed")
    return `Unable to copy. The ${label} is selected, so copy it with your keyboard.`;
  return "";
}

function CopyField({
  value,
  secret = false,
  defaultRevealed = false,
  label = secret ? "secret" : "value",
  disabled,
  className,
  ...props
}: CopyFieldProps) {
  const [revealed, setRevealed] = React.useState(defaultRevealed);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [inputDisabled, setInputDisabled] = React.useState(false);
  React.useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const follow = () => setInputDisabled(input.disabled);
    follow();
    const observer = new MutationObserver(follow);
    observer.observe(input, {
      attributes: true,
      attributeFilter: ["disabled"],
    });
    return () => observer.disconnect();
  }, []);
  const buttonsDisabled = disabled || inputDisabled;
  const [result, copy] = useCopy({
    text: value,
    onFailure: () => {
      flushSync(() => setRevealed(true));
      inputRef.current?.focus();
      inputRef.current?.select();
    },
  });
  const hidden = secret && !revealed;
  return (
    <InputGroup className={className}>
      <InputGroupInput
        ref={inputRef}
        readOnly
        disabled={disabled}
        value={hidden ? maskSecret(value) : value}
        spellCheck={false}
        autoComplete="off"
        className="font-mono text-ellipsis [unicode-bidi:plaintext] rtl:text-right"
        {...props}
      />
      <InputGroupAddon align="inline-end">
        {secret ? (
          <InputGroupButton
            variant="ghost"
            size="icon-sm"
            aria-label={`Show ${label}`}
            aria-pressed={revealed}
            disabled={buttonsDisabled}
            onClick={() => setRevealed((shown) => !shown)}
          >
            <span aria-hidden className="grid *:col-start-1 *:row-start-1">
              <EyeOff
                data-visible={revealed || undefined}
                className={iconSwap}
              />
              <Eye data-visible={!revealed || undefined} className={iconSwap} />
            </span>
          </InputGroupButton>
        ) : null}
        <InputGroupButton
          variant="ghost"
          size="icon-sm"
          aria-label={`Copy ${label}`}
          disabled={buttonsDisabled}
          onClick={copy}
        >
          <span aria-hidden className="grid *:col-start-1 *:row-start-1">
            <Check
              data-visible={result === "copied" || undefined}
              className={iconSwap}
            />
            <Copy
              data-visible={result !== "copied" || undefined}
              className={iconSwap}
            />
          </span>
        </InputGroupButton>
      </InputGroupAddon>
      <span role="status" className="sr-only">
        {copyMessage({ result, label })}
      </span>
    </InputGroup>
  );
}

export { CopyField, type CopyFieldProps };
