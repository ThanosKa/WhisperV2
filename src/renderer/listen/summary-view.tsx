import type { RefObject } from "react";
import { Button } from "@whisper/ui/components/button";
import { ScrollArea } from "@whisper/ui/components/scroll-area";
import { cn } from "@whisper/ui/lib/cn";
import {
  actionLists,
  hasAnyContent,
  insightsTitle,
  type SummaryState,
} from "./summary-state";

const HEADING = "mt-3 mb-1.5 px-2 text-small font-semibold text-foreground";

const ITEM =
  "h-auto min-h-7 w-full justify-start px-2 py-1.5 text-start font-sans text-small font-normal whitespace-normal";

const SUGGESTED = cn(
  ITEM,
  "rounded-s-none border-0 border-s-2 border-s-foreground/20 transition-[background-color,border-color,scale] hover:border-s-foreground/50 motion-safe:animate-reveal-fade",
);

export function SummaryView({
  state,
  hasCompletedRecording,
  onAsk,
  containerRef,
}: {
  state: SummaryState;
  hasCompletedRecording: boolean;
  onAsk: ({ text }: { text: string }) => void;
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  if (!hasAnyContent({ state })) {
    return (
      <ScrollArea viewportRef={containerRef}>
        <div className="min-h-50 px-4 pt-3 pb-4">
          <p className="m-0 flex h-25 items-center justify-center text-caption text-muted-foreground">
            Insights will appear here
          </p>
        </div>
      </ScrollArea>
    );
  }

  const { fixed, scrollable } = actionLists({ state });

  return (
    <ScrollArea viewportRef={containerRef}>
      <div className="box-border min-h-50 px-2 pt-1 pb-3">
        {state.latest.reply !== null && (
          <div
            key={state.latest.reply}
            data-section="reply"
            className="mx-2 mt-3 border-s-2 border-s-primary ps-2 motion-safe:animate-reveal-fade"
          >
            <p className="m-0 text-caption text-muted-foreground">Reply</p>
            <p className="m-0 text-small text-foreground">
              {state.latest.reply}
            </p>
          </div>
        )}
        <h2 className={HEADING}>
          {insightsTitle({
            allSummary: state.allSummary,
            allActions: state.allActions,
            presetId: state.presetId,
          })}
        </h2>
        {state.allSummary.length > 0 ? (
          <ul className="m-0 mb-3 flex max-h-25 list-none flex-col gap-1 overflow-y-auto px-2 text-small text-foreground">
            {state.allSummary.map((bullet) => (
              <li key={bullet}>• {bullet}</li>
            ))}
          </ul>
        ) : (
          state.hasReceivedFirstText && (
            <p className="m-0 px-2 py-1 text-small text-foreground">
              • No insights yet
            </p>
          )
        )}

        <h3 className={HEADING}>Actions</h3>
        {scrollable.length > 0 && (
          <div className="mb-2 flex max-h-30 flex-col gap-0.5 overflow-y-auto">
            {scrollable.map((action) => (
              <Button
                key={action}
                variant="item"
                size="sm"
                className={SUGGESTED}
                onClick={() => onAsk({ text: action })}
              >
                {action}
              </Button>
            ))}
          </div>
        )}
        {state.hasReceivedFirstText && (
          <div className="flex flex-col gap-0.5">
            {fixed.map((action) => (
              <Button
                key={action}
                variant="item"
                size="sm"
                className={ITEM}
                onClick={() => onAsk({ text: action })}
              >
                {action}
              </Button>
            ))}
          </div>
        )}

        {hasCompletedRecording && state.allFollowUps.length > 0 && (
          <div className="motion-safe:animate-reveal-fade">
            <h3 data-section="followups" className={HEADING}>
              Follow-Ups
            </h3>
            <div className="flex flex-col gap-0.5">
              {state.allFollowUps.map((followUp) => (
                <Button
                  key={followUp}
                  variant="item"
                  size="sm"
                  className={ITEM}
                  onClick={() => onAsk({ text: followUp })}
                >
                  {followUp}
                </Button>
              ))}
            </div>
          </div>
        )}

        <p className="mt-4 mb-1 text-center text-small text-muted-foreground">
          Click to ask Whisper
        </p>
      </div>
    </ScrollArea>
  );
}
