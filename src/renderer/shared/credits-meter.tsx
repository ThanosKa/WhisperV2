import {
  Meter,
  MeterBar,
  MeterLabel,
  MeterValue,
} from "@whisper/ui/components/meter";
import type { CreditsUsage } from "@/renderer/shared/credits-usage";

export function CreditsMeter({ usage }: { usage: CreditsUsage }) {
  switch (usage.kind) {
    case "unavailable":
      return (
        <p className="text-caption text-muted-foreground">
          Your Credits balance is not available right now.
        </p>
      );
    case "balance":
      return (
        <p className="text-small font-medium text-foreground tabular-nums">
          {usage.balance}
        </p>
      );
    case "used":
      return (
        <div className="flex flex-col gap-1.5">
          <Meter value={usage.percent} tone={usage.tone} className="gap-y-1.5">
            <MeterLabel className="text-caption font-medium text-muted-foreground">
              Credits
            </MeterLabel>
            <MeterValue className="text-small font-medium text-foreground">
              {() => usage.label}
            </MeterValue>
            <MeterBar />
          </Meter>
          {usage.caption !== null && (
            <p className="text-caption text-muted-foreground">
              {usage.caption}
            </p>
          )}
        </div>
      );
  }
}
