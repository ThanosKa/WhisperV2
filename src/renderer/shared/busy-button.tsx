import { Button, type ButtonProps } from "@whisper/ui/components/button";
import { useState, type ReactNode } from "react";

type BusyButtonProps = {
  action: () => Promise<void>;
  children: ReactNode;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string | undefined;
  "aria-label"?: string;
};

export function BusyButton({
  action,
  children,
  variant,
  size,
  className,
  "aria-label": ariaLabel,
}: BusyButtonProps) {
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    void action().finally(() => setBusy(false));
  };
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      aria-label={ariaLabel}
      pending={busy}
      onClick={run}
    >
      {children}
    </Button>
  );
}
