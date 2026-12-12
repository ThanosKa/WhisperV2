import type { RefObject } from "react";
import {
  actionLists,
  hasAnyContent,
  insightsTitle,
  type SummaryState,
} from "./summary-state";

const CONTAINER =
  "relative z-1 box-border max-h-112.5 min-h-50 overflow-y-auto px-4 pt-3 pb-4 listen-scrollbar";

const EMPTY_STATE =
  "flex h-25 items-center justify-center text-old-caption text-old-muted-foreground";

const TITLE =
  "mt-3 mb-2 block font-helvetica text-subheading font-medium text-old-foreground";

const SUMMARY_LIST = "mb-4 max-h-25 overflow-y-auto pr-1 listen-scrollbar-thin";
const ACTIONS_LIST = "mb-4 max-h-30 overflow-y-auto pr-1 listen-scrollbar-thin";

const ITEM =
  "my-1 rounded-old-sm bg-transparent px-2 py-1.5 text-reading leading-[1.4] wrap-break-word text-old-foreground";

const CLICKABLE =
  "plain-button block w-[-webkit-fill-available] cursor-pointer text-left transition-all hover:translate-x-0.5 hover:bg-old-border";

const SUGGESTED =
  "plain-button mx-1 my-0.5 block w-[-webkit-fill-available] text-left animate-listen-fade-in cursor-pointer rounded-old-sm border-l-2 border-l-white-a20 bg-transparent px-2 py-1.5 text-reading leading-[1.4] wrap-break-word text-old-foreground opacity-0 transition-all hover:translate-x-0.5 hover:border-l-white-a50 hover:bg-old-border";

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
      <div ref={containerRef} className={CONTAINER}>
        <div className={EMPTY_STATE}>Insights will appear here</div>
      </div>
    );
  }

  const { fixed, scrollable } = actionLists({ state });

  return (
    <div ref={containerRef} className={CONTAINER}>
      <div className={TITLE}>
        {insightsTitle({
          allSummary: state.allSummary,
          allActions: state.allActions,
          presetId: state.presetId,
        })}
      </div>
      {state.allSummary.length > 0 ? (
        <div className={SUMMARY_LIST}>
          {state.allSummary.map((bullet) => (
            <div key={bullet} className={ITEM}>
              • {bullet}
            </div>
          ))}
        </div>
      ) : (
        state.hasReceivedFirstText && (
          <div className={ITEM}>• No insights yet</div>
        )
      )}

      <div className={TITLE}>Actions</div>
      {scrollable.length > 0 && (
        <div className={ACTIONS_LIST}>
          {scrollable.map((action) => (
            <button
              type="button"
              key={action}
              className={SUGGESTED}
              onClick={() => onAsk({ text: action })}
            >
              {action}
            </button>
          ))}
        </div>
      )}
      {state.hasReceivedFirstText && (
        <div>
          {fixed.map((action) => (
            <button
              type="button"
              key={action}
              className={`${ITEM} ${CLICKABLE}`}
              onClick={() => onAsk({ text: action })}
            >
              {action}
            </button>
          ))}
        </div>
      )}

      {hasCompletedRecording && state.allFollowUps.length > 0 && (
        <>
          <div data-section="followups" className={TITLE}>
            Follow-Ups
          </div>
          {state.allFollowUps.map((followUp) => (
            <button
              type="button"
              key={followUp}
              className={`${ITEM} ${CLICKABLE}`}
              onClick={() => onAsk({ text: followUp })}
            >
              {followUp}
            </button>
          ))}
        </>
      )}

      <div className="mt-4 mb-2 px-2 py-1 text-center text-old-small font-normal text-old-muted-foreground">
        Click to ask Whisper
      </div>
    </div>
  );
}
