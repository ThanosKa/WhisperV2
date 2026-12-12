"use client";

import { Button } from "@whisper/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@whisper/ui/components/tooltip";

type TipButtonProps = {
  label: string;
  tip?: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  className?: string | undefined;
  children: React.ReactNode;
};

export function TipButton({
  label,
  tip = label,
  onClick,
  disabled = false,
  className,
  children,
}: TipButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            onClick={onClick}
            disabled={disabled}
            className={className}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}
