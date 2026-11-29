import type { AskHeader as AskHeaderState } from './ask-state';
import { truncatedQuestion } from './ask-text';
import { BrainIcon, CheckIcon, CloseIcon, CopyIcon, GlobeIcon, SparklesIcon } from './ask-icons';

// The header: what the window is doing (Searching, Analyze, Thinking, AI Response) with its icon and
// dots, the question cut to 30 characters, and the copy and close buttons. Hidden until there is a
// request or an answer.

const COPY_BUTTON =
    'relative flex h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xs border border-white-a15 bg-white-a5 p-1 text-gray-180-a80 transition-[background-color] hover:bg-border';

// The copy icon and the check sit on top of each other and swap with a fade and a scale
const COPY_ICON = 'pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 transition-[opacity,scale] duration-(--transition-duration-base) ease-css-in-out';

const CLOSE_BUTTON =
    'flex size-5 cursor-pointer items-center justify-center rounded-2xl border-none bg-white-a5 p-1 text-foreground outline -outline-offset-1 outline-white-a30 backdrop-blur-[0.5px] hover:bg-border hover:text-foreground';

const ICON = 'size-4 stroke-white-a90';

const DOT = 'size-1.5 animate-ask-dot-bounce rounded-circle bg-foreground';

/** The three bouncing dots, in the header and in the thread while the answer has no text yet. */
export function ThinkingDots({ className = '' }: { className?: string }) {
    return (
        <div className={`inline-flex items-center gap-1 ${className}`}>
            <div className={`${DOT} [animation-delay:-0.32s]`} />
            <div className={`${DOT} [animation-delay:-0.16s]`} />
            <div className={`${DOT} [animation-delay:0s]`} />
        </div>
    );
}

export function AskHeader({
    visible,
    header,
    question,
    copied,
    onCopy,
    onClose,
}: {
    visible: boolean;
    header: AskHeaderState;
    question: string;
    copied: boolean;
    onCopy: () => void;
    onClose: () => void;
}) {
    return (
        <div
            className={`response-header box-border h-10 shrink-0 items-center justify-between rounded-t-md border-b border-white-a15 bg-transparent px-4 py-3 ${visible ? 'flex' : 'hidden'}`}
        >
            <div className="flex shrink-0 items-center gap-2">
                <div className="flex w-5 shrink-0 items-center justify-center">
                    {header.icon === 'globe' ? (
                        <GlobeIcon className={ICON} />
                    ) : header.icon === 'brain' ? (
                        <BrainIcon className={ICON} />
                    ) : (
                        <SparklesIcon className={ICON} />
                    )}
                </div>
                <span
                    className={`relative overflow-hidden text-reading font-medium whitespace-nowrap text-white-a90 transition-all duration-(--transition-duration-slow) ease-css-in-out ${header.pulsing ? 'animate-ask-text-pulse' : ''}`}
                >
                    {header.label}
                </span>
                {header.dots && <ThinkingDots className="ml-2" />}
            </div>
            <div className="flex flex-1 items-center justify-end gap-2">
                {question !== '' && (
                    <span className="mr-2 max-w-75 overflow-hidden rounded-sm border border-white-a15 bg-white-a5 px-2 py-1 text-small text-ellipsis whitespace-nowrap text-foreground transition-[background-color] hover:bg-border">
                        {truncatedQuestion({ question })}
                    </span>
                )}
                <div className="flex shrink-0 items-center gap-2">
                    <button type="button" className={COPY_BUTTON} onClick={onCopy}>
                        <CopyIcon className={`${COPY_ICON} ${copied ? 'scale-50 opacity-0' : ''}`} width={14} height={14} />
                        <CheckIcon className={`${COPY_ICON} ${copied ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} width={16} height={16} />
                    </button>
                    <button type="button" className={CLOSE_BUTTON} onClick={onClose}>
                        <CloseIcon />
                    </button>
                </div>
            </div>
        </div>
    );
}
