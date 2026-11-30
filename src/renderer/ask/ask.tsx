import { useCallback, useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { useIpcEvent } from '@/renderer/shared/hooks/use-ipc-event';
import { AskHeader } from './ask-header';
import { AskInput } from './ask-input';
import {
    askHeader,
    askIndicators,
    askReducer,
    closesOnEscape,
    emptyAsk,
    hasResponse,
    interruptsOnEscape,
    isTypingDue,
    streamErrorText,
    typewriterDelay,
    wordsDue,
    type AskAction,
    type AskView,
} from './ask-state';
import { askWindowHeight, conversationText, growsWindow, type CopyBlock } from './ask-text';
import { AnswerMessage, InterruptedLine, QuestionMessage, SearchLine, WaitingMessage } from './ask-thread';

// The Ask window: a thread of questions and answers, the header over it and the input bar under it.
// Main runs each request and sends its state (`ask:stateUpdate`) as it goes; the window adds the
// question, types the answer out word by word as it streams in, and asks main for its height as its
// content grows (50 to 650 px). Escape interrupts an answer, or closes the empty window.

const PANEL = 'ask-glass relative box-border flex h-full w-full flex-col rounded-md border border-white-a40 bg-background backdrop-blur-[25px]';

const THREAD =
    'response-container ask-scrollbar relative max-h-125 min-h-0 flex-1 overflow-y-auto bg-transparent p-4 pl-12 text-body leading-[1.6] select-text';

const ANALYZE_MS = 800;
const COPIED_FOR_MS = 1500;
const FIRST_HEIGHT_DELAY_MS = 300;
// A thread this close to its end follows the answer as it is typed
const BOTTOM_TOLERANCE = 24;

const reduce = (state: AskView, action: AskAction) => askReducer({ state, action });

// The thread's parts that call for a scroll to the end: a new question, a new waiting line or search
// line, new sources, and (while the thread follows) more of the answer typed out
const scrollMarks = ({ state }: { state: AskView }) => {
    const indicators = askIndicators({ state });
    return {
        questions: state.thread.filter(item => item.kind === 'question').length,
        answers: state.thread.filter(item => item.kind === 'answer').length,
        sources: state.thread.filter(item => item.kind === 'answer' && item.sources !== null).length,
        typed: state.thread.reduce((total, item) => total + (item.kind === 'answer' ? item.shown : 0), 0),
        waiting: indicators.waiting,
        searching: indicators.search !== null,
    };
};

export function AskWindow() {
    const [state, dispatch] = useReducer(reduce, emptyAsk);
    const [useScreenCapture, setUseScreenCapture] = useState(true);
    const [webSearchEnabled, setWebSearchEnabled] = useState(false);
    const [copied, setCopied] = useState(false);

    const panel = useRef<HTMLDivElement>(null);
    const thread = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const answerContents = useRef(new Map<number, HTMLDivElement>());
    const heightThrottled = useRef(false);
    const followsThread = useRef(true);
    const lastMarks = useRef(scrollMarks({ state: emptyAsk }));
    const lastTick = useRef(0);
    const typingIdle = useRef(true);

    const indicators = askIndicators({ state });
    const showsResponse = hasResponse({ state });

    // ── The window's height ──────────────────────────────────────────────────────────────────────

    // The panel's content plus 10 px, between 50 and 650, once the frame is drawn
    const adjustHeight = useEffectEvent(() => {
        if (panel.current === null) return;
        const height = askWindowHeight({ contentHeight: panel.current.scrollHeight });
        window.api.ask.adjustWindowHeight({ height }).catch(() => undefined);
    });

    // At most one request per frame
    const adjustHeightThrottled = useEffectEvent(() => {
        if (heightThrottled.current) return;
        heightThrottled.current = true;
        requestAnimationFrame(() => {
            adjustHeight();
            heightThrottled.current = false;
        });
    });

    useEffect(() => {
        const first = setTimeout(() => adjustHeight(), FIRST_HEIGHT_DELAY_MS);
        // A panel that outgrows the window makes it taller at once
        const observer = new ResizeObserver(entries => {
            for (const entry of entries) {
                const contentHeight = entry.contentRect.height;
                if (growsWindow({ contentHeight, windowHeight: window.innerHeight })) {
                    window.api.ask.adjustWindowHeight({ height: askWindowHeight({ contentHeight }) }).catch(() => undefined);
                }
            }
        });
        if (panel.current !== null) observer.observe(panel.current);
        return () => {
            clearTimeout(first);
            observer.disconnect();
        };
    }, []);

    // Every change to the thread or the request may change the height
    useEffect(() => {
        adjustHeightThrottled();
    }, [state]);

    // ── The input ────────────────────────────────────────────────────────────────────────────────

    const focusInput = () => requestAnimationFrame(() => input.current?.focus());

    // Main keeps the screen capture setting; it starts on
    useEffect(() => {
        window.api.ask.setUseScreenCapture({ useScreenCapture: true }).catch(() => undefined);
    }, []);

    useEffect(() => {
        if (state.showTextInput) focusInput();
    }, [state.showTextInput]);

    const send = () => {
        const field = input.current;
        const text = field?.value.trim() || 'Assist me';
        if (field) field.value = '';
        dispatch({ kind: 'send', text });
        window.api.ask.sendQuestion({ text, useScreenCapture, webSearchEnabled }).catch(() => undefined);
    };

    const toggleScreenCapture = () => {
        const next = !useScreenCapture;
        setUseScreenCapture(next);
        window.api.ask.setUseScreenCapture({ useScreenCapture: next }).catch(() => undefined);
    };

    // ── Main's state ─────────────────────────────────────────────────────────────────────────────

    useIpcEvent({
        channel: 'ask:stateUpdate',
        listener: main => {
            dispatch({ kind: 'main-state', state: main });
            if (main.showTextInput) focusInput();
        },
    });

    useIpcEvent({
        channel: 'ask-response-stream-error',
        listener: ({ error }) => dispatch({ kind: 'stream-error', text: streamErrorText({ error, apiBaseUrl: window.api.env.API_BASE_URL }) }),
    });

    // The header says Analyze for the first 800 ms of a request
    useEffect(() => {
        if (state.analyzeRun === 0) return;
        const timer = setTimeout(() => dispatch({ kind: 'analyze-elapsed' }), ANALYZE_MS);
        return () => clearTimeout(timer);
    }, [state.analyzeRun]);

    // ── The typewriter ───────────────────────────────────────────────────────────────────────────

    // A word after a wait of about a millisecond; a tick that comes late types the words owed
    const typingDue = isTypingDue({ state });
    useEffect(() => {
        if (!typingDue) {
            typingIdle.current = true;
            return;
        }
        if (typingIdle.current) {
            typingIdle.current = false;
            lastTick.current = performance.now();
        }
        const timer = setTimeout(() => {
            const now = performance.now();
            dispatch({ kind: 'type-next', words: wordsDue({ elapsedMs: now - lastTick.current }) });
            lastTick.current = now;
        }, typewriterDelay({ wordIndex: state.wordCount }));
        return () => clearTimeout(timer);
    }, [state, typingDue]);

    // ── Scrolling ────────────────────────────────────────────────────────────────────────────────

    const scrollToEnd = () =>
        requestAnimationFrame(() => {
            if (thread.current !== null) thread.current.scrollTop = thread.current.scrollHeight;
        });

    // The thread follows the answer while it is at its end; scrolling up stops that
    const trackScroll = () => {
        const container = thread.current;
        if (container === null) return;
        followsThread.current = container.scrollHeight - container.scrollTop - container.clientHeight <= BOTTOM_TOLERANCE;
    };

    useEffect(() => {
        const marks = scrollMarks({ state });
        const last = lastMarks.current;
        lastMarks.current = marks;
        // A new answer, the dots and the search line bring the thread back to following
        if (marks.answers > last.answers || marks.waiting !== null || marks.searching) followsThread.current = true;
        const added =
            marks.questions > last.questions ||
            (marks.waiting !== null && marks.waiting !== last.waiting) ||
            (marks.searching && !last.searching) ||
            marks.sources > last.sources;
        if (added || (marks.typed > last.typed && followsThread.current)) scrollToEnd();
    }, [state]);

    // ── Escape, copy and close ───────────────────────────────────────────────────────────────────

    const close = () => {
        dispatch({ kind: 'close' });
        window.api.ask.close().catch(() => undefined);
    };

    const interrupt = () => {
        dispatch({ kind: 'interrupt-requested' });
        void window.api.ask
            .interruptStream()
            .catch(() => undefined)
            .finally(() => dispatch({ kind: 'stop' }));
    };

    const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        if (interruptsOnEscape({ state })) interrupt();
        else if (closesOnEscape({ state })) close();
    });

    useEffect(() => {
        const listener = (event: KeyboardEvent) => onKeyDown(event);
        document.addEventListener('keydown', listener);
        return () => document.removeEventListener('keydown', listener);
    }, []);

    const registerAnswer = useCallback(({ id, element }: { id: number; element: HTMLDivElement | null }) => {
        if (element === null) answerContents.current.delete(id);
        else answerContents.current.set(id, element);
    }, []);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_FOR_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    // The whole thread as questions and answers, each answer as it shows on screen
    const copyConversation = () => {
        if (copied) return;
        const blocks = state.thread.flatMap((item): CopyBlock[] => {
            switch (item.kind) {
                case 'question':
                    return [{ kind: 'question', text: item.text }];
                case 'answer':
                    return [{ kind: 'answer', text: answerContents.current.get(item.id)?.textContent ?? '', sources: item.sources }];
                case 'interrupted':
                    return [];
            }
        });
        if (indicators.waiting !== null) blocks.push({ kind: 'waiting' });
        const text = conversationText({ blocks, currentQuestion: state.currentQuestion, currentResponse: state.currentResponse, citations: state.citations });
        // A copy the system refuses leaves the icon as it was
        void navigator.clipboard.writeText(text).then(() => setCopied(true), () => undefined);
    };

    return (
        <div className="block h-full w-full cursor-default font-system text-foreground select-none [transform:translate3d(0,0,0)] backface-hidden will-change-[transform,opacity]">
            <div ref={panel} className={PANEL}>
                <AskHeader
                    visible={showsResponse}
                    header={askHeader({ state })}
                    question={state.currentQuestion}
                    copied={copied}
                    onCopy={copyConversation}
                    onClose={close}
                />

                <div ref={thread} className={`${THREAD} ${showsResponse ? '' : 'hidden'}`} onScroll={trackScroll}>
                    {state.thread.map(item => {
                        switch (item.kind) {
                            case 'question':
                                return <QuestionMessage key={item.id} text={item.text} screenshot={item.screenshot} />;
                            case 'answer':
                                return (
                                    <AnswerMessage
                                        key={item.id}
                                        id={item.id}
                                        text={item.text.slice(0, item.shown)}
                                        done={item.done}
                                        sources={item.sources}
                                        links={item.citationLinks}
                                        contentRef={registerAnswer}
                                    />
                                );
                            case 'interrupted':
                                return <InterruptedLine key={item.id} />;
                        }
                    })}
                    {indicators.search !== null && <SearchLine status={indicators.search} />}
                    {indicators.waiting !== null && <WaitingMessage waiting={indicators.waiting} />}
                </div>

                <AskInput
                    inputRef={input}
                    visible={state.showTextInput}
                    hasResponse={showsResponse}
                    webSearchEnabled={webSearchEnabled}
                    useScreenCapture={useScreenCapture}
                    onSend={send}
                    onToggleWebSearch={() => setWebSearchEnabled(enabled => !enabled)}
                    onToggleScreenCapture={toggleScreenCapture}
                />
            </div>
        </div>
    );
}
