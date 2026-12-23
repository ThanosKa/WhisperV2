import { Button } from "@whisper/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@whisper/ui/components/tooltip";
import type { ContextShown } from "./ask-state";

const RADIUS = 5.5;
const LENGTH = 2 * Math.PI * RADIUS;
const OPEN_DELAY_MS = 100;

export function ContextRing({ context }: { context: ContextShown }) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={OPEN_DELAY_MS}
        closeOnClick={false}
        render={
          <Button
            variant="item"
            size="icon-sm"
            aria-label={context.label}
            onMouseDown={(event) => event.preventDefault()}
          />
        }
      >
        <svg
          aria-hidden
          viewBox="0 0 14 14"
          className="size-3.5 -rotate-90 fill-none"
          strokeWidth={2}
        >
          <circle
            cx={7}
            cy={7}
            r={RADIUS}
            className="stroke-muted-foreground/30 forced-colors:stroke-current forced-colors:opacity-40"
          />
          <circle
            cx={7}
            cy={7}
            r={RADIUS}
            strokeDasharray={LENGTH}
            strokeDashoffset={LENGTH * (1 - context.percent / 100)}
            className={`${context.nearFull ? "stroke-warning" : "stroke-muted-foreground"} transition-[stroke] forced-colors:stroke-current motion-safe:transition-[stroke,stroke-dashoffset] motion-safe:duration-slow motion-safe:ease-smooth-in-out`}
          />
        </svg>
      </TooltipTrigger>
      <TooltipContent className="tabular-nums">
        <span className="block font-medium">{context.label}</span>
        <span className="block text-pretty">{context.text}</span>
      </TooltipContent>
    </Tooltip>
  );
}
