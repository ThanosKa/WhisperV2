import type { RefObject } from 'react';
import { actionLists, displayAction, hasAnyContent, insightsTitle, type SummaryState } from './summary-state';

// The live insights: a title, the summary bullets, the suggested questions (a scrolling list, then
// the fixed ones), and after the recording the follow-up questions. A click on a question asks it
// in the Ask window. The text shows as plain text: the Lit view meant to render it as markdown, but
// the scripts it loaded for that were never found (see the ticket's comments).

const CONTAINER = 'relative z-1 box-border max-h-112.5 min-h-50 overflow-y-auto px-4 pt-3 pb-4 listen-scrollbar';

const EMPTY_STATE = 'flex h-25 items-center justify-center text-caption text-muted-foreground';

const TITLE = 'mt-3 mb-2 block font-helvetica text-subheading font-medium text-foreground';

// The lists scroll inside the insights, so each has its own scrollbar
const SUMMARY_LIST = 'mb-4 max-h-25 overflow-y-auto pr-1 listen-scrollbar-thin';
const ACTIONS_LIST = 'mb-4 max-h-30 overflow-y-auto pr-1 listen-scrollbar-thin';

const ITEM = 'my-1 rounded-sm bg-transparent px-2 py-1.5 text-reading leading-[1.4] wrap-break-word text-foreground';

// A line you can click: it slides 2px right under the pointer
const CLICKABLE =
    'cursor-pointer transition-all hover:translate-x-0.5 hover:bg-border';

const SUGGESTED =
    'mx-1 my-0.5 animate-listen-fade-in cursor-pointer rounded-sm border-l-2 border-l-white-a20 bg-transparent px-2 py-1.5 text-reading leading-[1.4] wrap-break-word text-foreground opacity-0 transition-all hover:translate-x-0.5 hover:border-l-white-a50 hover:bg-border';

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
            <div className={TITLE}>{insightsTitle({ allSummary: state.allSummary, allActions: state.allActions, presetId: state.presetId })}</div>
            {state.allSummary.length > 0 ? (
                <div className={SUMMARY_LIST}>
                    {state.allSummary.map(bullet => (
                        <div key={bullet} className={ITEM}>
                            • {bullet}
                        </div>
                    ))}
                </div>
            ) : (
                state.hasReceivedFirstText && <div className={ITEM}>• No insights yet</div>
            )}

            <div className={TITLE}>Actions</div>
            {scrollable.length > 0 && (
                <div className={ACTIONS_LIST}>
                    {scrollable.map(action => (
                        <div key={action} className={SUGGESTED} onClick={() => onAsk({ text: action })}>
                            {displayAction({ action })}
                        </div>
                    ))}
                </div>
            )}
            {state.hasReceivedFirstText && (
                <div>
                    {fixed.map(action => (
                        <div key={action} className={`${ITEM} ${CLICKABLE}`} onClick={() => onAsk({ text: action })}>
                            {action}
                        </div>
                    ))}
                </div>
            )}

            {hasCompletedRecording && state.allFollowUps.length > 0 && (
                <>
                    <div data-section="followups" className={TITLE}>
                        Follow-Ups
                    </div>
                    {state.allFollowUps.map(followUp => (
                        <div key={followUp} className={`${ITEM} ${CLICKABLE}`} onClick={() => onAsk({ text: followUp })}>
                            {followUp}
                        </div>
                    ))}
                </>
            )}

            <div className="mt-4 mb-2 px-2 py-1 text-center text-small font-normal text-muted-foreground">Click to ask Whisper</div>
        </div>
    );
}
