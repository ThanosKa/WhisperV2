import { memo, useEffect, useRef, useState } from 'react';
import type { ScreenshotData } from '@/shared/ipc-types';
import { Markdown } from '@/renderer/shared/markdown/markdown';
import { ThinkingDots } from './ask-header';
import { CheckIcon, CopyIcon, GlobeIcon } from './ask-icons';
import type { Citation, SearchStatus } from './ask-state';
import { messageCopyText } from './ask-text';
import { ScreenshotIndicator } from './screenshot-indicator';

// The thread's messages: the user's questions on the right, the answers on the left, and while an
// answer has no text yet the search line or the waiting dots. Each message shows a copy button while
// the pointer is over it (an answer only once it is typed out).

const MESSAGE = 'group relative mb-2.5 flex animate-ask-message-in items-start gap-2 pb-7';
const QUESTION = `${MESSAGE} justify-end`;
const ANSWER = `${MESSAGE} flex-col justify-start`;
// The message text's box
const CONTENT = 'msg-content my-1.5 overflow-visible';

const COPY_BUTTON =
    'pointer-events-none absolute bottom-0 left-0 z-10 size-6 cursor-pointer items-center justify-center rounded-sm border border-white-a30 bg-black-a80 p-1 opacity-0 [transition:opacity_var(--transition-duration-base)_var(--ease-css),background-color_var(--transition-duration-fast)_var(--ease-css)] group-hover:pointer-events-auto group-hover:opacity-100 hover:bg-black-a90';
const COPY_ICON = 'pointer-events-none size-3 text-white-a90 transition-[opacity,scale] duration-(--transition-duration-base) ease-css';

const COPIED_FOR_MS = 1500;

const NO_CITATIONS: Citation[] = [];

function MessageCopyButton({ visible, text, sources }: { visible: boolean; text: () => string; sources: Citation[] | null }) {
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_FOR_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    const copy = () => {
        const copyText = messageCopyText({ text: text(), sources });
        if (copyText === null) return;
        // A copy the system refuses leaves the icon as it was
        void navigator.clipboard.writeText(copyText).then(() => setCopied(true), () => undefined);
    };

    return (
        <button type="button" className={`${COPY_BUTTON} ${visible ? 'flex' : 'hidden'}`} onClick={copy}>
            <CopyIcon className={`${COPY_ICON} ${copied ? 'scale-50 opacity-0' : ''}`} width={12} height={12} />
            <CheckIcon className={`${COPY_ICON} absolute ${copied ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} width={12} height={12} />
        </button>
    );
}

export function QuestionMessage({ text, screenshot }: { text: string; screenshot: ScreenshotData | null }) {
    return (
        <div className={QUESTION}>
            <div className="flex flex-col items-end">
                <div className={`${CONTENT} max-w-75 rounded-xl border border-white-a15 bg-white-a5 px-3 py-2 break-words text-white-a95`}>{text}</div>
                {screenshot !== null && <ScreenshotIndicator screenshot={screenshot} />}
            </div>
            <MessageCopyButton visible text={() => text} sources={null} />
        </div>
    );
}

// A web search answer's sources, under it: one card per page, opened in the system browser
function Sources({ sources }: { sources: Citation[] }) {
    const open = ({ url }: { url: string }) => window.api.common.openExternal(url).catch(() => undefined);

    return (
        <div className="mt-4 w-full animate-ask-sources-in border-t border-border pt-3">
            <div className="mb-2 text-caption font-semibold tracking-[0.5px] text-foreground uppercase">Sources</div>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">
                {sources.map(citation => {
                    const hostname = new URL(citation.url).hostname;
                    return (
                        <div
                            key={citation.url}
                            className="flex max-w-50 flex-none cursor-pointer items-center gap-2 rounded-lg border border-border bg-white-a5 px-2.5 py-1.5 transition-all duration-(--transition-duration-base) ease-css hover:border-white-a20 hover:bg-border"
                            onClick={event => {
                                event.preventDefault();
                                event.stopPropagation();
                                void open({ url: citation.url });
                            }}
                        >
                            <img src={`https://www.google.com/s2/favicons?domain=${hostname}&sz=32`} alt="" className="size-4 shrink-0 rounded-sm" />
                            <div className="flex min-w-0 flex-col">
                                <div className="truncate text-caption font-medium text-white-a90">{citation.title}</div>
                                <div className="truncate text-tiny text-zinc-400">{hostname}</div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/**
 * An answer: its markdown as typed so far, the copy button once it is typed out, and its sources.
 * A finished answer does not render again while the next one is typed.
 */
export const AnswerMessage = memo(function AnswerMessage({
    id,
    text,
    done,
    sources,
    links,
    contentRef,
}: {
    id: number;
    text: string;
    done: boolean;
    sources: Citation[] | null;
    links: Citation[] | null;
    contentRef: ({ id, element }: { id: number; element: HTMLDivElement | null }) => void;
}) {
    const content = useRef<HTMLDivElement | null>(null);
    return (
        <div className={ANSWER}>
            <div
                ref={element => {
                    content.current = element;
                    contentRef({ id, element });
                }}
                className={`${CONTENT} box-border`}
            >
                <Markdown text={text} citations={links ?? NO_CITATIONS} />
            </div>
            <MessageCopyButton visible={done} text={() => content.current?.textContent ?? ''} sources={sources} />
            {sources !== null && <Sources sources={sources} />}
        </div>
    );
});

// "Searching the web for <queries>", with the globe pulsing and the active part shining
export function SearchLine({ status }: { status: SearchStatus }) {
    const shiny = 'ask-shiny animate-ask-shiny';
    return (
        <div className={ANSWER}>
            <div className={`${CONTENT} box-border flex w-full max-w-full animate-ask-search-in flex-col items-start gap-0`}>
                <div className="flex w-full flex-col gap-1 text-reading font-normal text-zinc-400">
                    <div className="block w-full leading-[1.5]">
                        <div className="-mt-0.5 mr-2 inline-flex animate-ask-globe-pulse items-center justify-center align-middle text-zinc-400">
                            <GlobeIcon className="size-4" width={16} height={16} />
                        </div>
                        <span className={`inline text-reading text-zinc-400 ${status.shiny === 'label' ? shiny : ''}`}>{status.label}</span>
                        <span className={`inline text-reading font-medium text-foreground ${status.shiny === 'query' ? shiny : ''}`}>{status.query}</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

// While main loads, one pulsing dot; once it streams with no text yet, three bouncing dots
export function WaitingMessage({ waiting }: { waiting: 'loading' | 'streaming' }) {
    return (
        <div className={ANSWER}>
            <div className={`${CONTENT} box-border flex items-center py-2`}>
                {waiting === 'loading' ? (
                    <div className="ml-2 inline-flex items-center justify-center">
                        <div className="size-2 animate-ask-dot-pulse rounded-circle bg-foreground" />
                    </div>
                ) : (
                    <ThinkingDots className="ml-2" />
                )}
            </div>
        </div>
    );
}

export function InterruptedLine() {
    return <div className="mt-4 animate-ask-interrupted-in border-t border-white-a20 pt-2 text-start text-caption text-white-a50 opacity-0">Interrupted</div>;
}
