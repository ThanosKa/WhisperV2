import {
  Collapsible,
  CollapsibleChevron,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@whisper/ui/components/collapsible";
import { Shimmer } from "@whisper/ui/components/shimmer";
import { StatusIcon } from "@whisper/ui/components/status";
import { useMounted } from "@whisper/ui/hooks/use-mounted";
import { cn } from "@whisper/ui/lib/cn";
import type { AskActivity, AskStep } from "@/shared/ask-thread";
import { activityText } from "./ask-state";
import { stepsText, stepText } from "./ask-text";

function StepItem({
  status,
  text,
}: {
  status: "done" | "error" | "running";
  text: string;
}) {
  return (
    <li className="flex items-start gap-2 text-small text-muted-foreground">
      <StatusIcon status={status} className="mt-0.5 size-3.5" />
      <span className="min-w-0 wrap-anywhere">{text}</span>
    </li>
  );
}

export function StepsRow({
  steps,
  live,
}: {
  steps: AskStep[];
  live: AskActivity | null;
}) {
  const mounted = useMounted();
  const summary = stepsText({ steps });
  const label = live === null ? summary.done : activityText({ activity: live });
  return (
    <Collapsible className="-ms-2 w-full first:-mt-2">
      <CollapsibleTrigger
        variant="item"
        className="h-9 max-w-full justify-start gap-2 px-2 text-start text-muted-foreground"
      >
        {label !== "" && (
          <Shimmer
            key={label}
            active={live !== null}
            className={cn(
              "min-w-0 truncate transition-[opacity] duration-fast",
              mounted && "starting:opacity-0",
            )}
          >
            {label}
          </Shimmer>
        )}
        {live === null && summary.failed !== "" && (
          <span className="flex shrink-0 items-center gap-1.5">
            <StatusIcon status="error" className="size-3.5" />
            {summary.failed}
          </span>
        )}
        <CollapsibleChevron size="md" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="ms-4 mb-2 border-s border-border ps-3.75">
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 py-1">
            {steps.map((step, index) => (
              <StepItem
                key={`${step.kind}-${index}`}
                status={step.failed ? "error" : "done"}
                text={stepText({ step })}
              />
            ))}
            {live !== null && (
              <StepItem
                key="live"
                status="running"
                text={activityText({ activity: live })}
              />
            )}
          </ul>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
