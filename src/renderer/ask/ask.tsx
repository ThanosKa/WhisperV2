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


const PANEL = 'ask-glass relative box-border flex h-full w-full flex-col rounded-md border border-white-a40 bg-background backdrop-blur-[25px]';

const THREAD =
    'response-container ask-scrollbar relative max-h-125 min-h-0 flex-1 overflow-y-auto bg-transparent p-4 pl-12 text-body leading-[1.6] select-text';

const ANALYZE_MS = 800;
const COPIED_FOR_MS = 1500;
const FIRST_HEIGHT_DELAY_MS = 300;
const BOTTOM_TOLERANCE = 24;

const askViewReducer = (state: AskView, action: AskAction) => askReducer({ state, action });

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
    const [state, dispatch] = useReducer(askViewReducer, emptyAsk);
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


    const adjustHeight = useEffectEvent(() => {
        if (panel.current === null) return;
        const height = askWindowHeight({ contentHeight: panel.current.scrollHeight });
        window.api.ask.adjustWindowHeight({ height }).catch(() => undefined);
    });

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

    useEffect(() => {
        adjustHeightThrottled();
    }, [state]);


    const focusInput = () => requestAnimationFrame(() => input.current?.focus());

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

    useEffect(() => {
        if (state.analyzeRun === 0) return;
        const timer = setTimeout(() => dispatch({ kind: 'analyze-elapsed' }), ANALYZE_MS);
        return () => clearTimeout(timer);
    }, [state.analyzeRun]);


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


    const scrollToEnd = () =>
        requestAnimationFrame(() => {
            if (thread.current !== null) thread.current.scrollTop = thread.current.scrollHeight;
        });

    const trackScroll = () => {
        const container = thread.current;
        if (container === null) return;
        followsThread.current = container.scrollHeight - container.scrollTop - container.clientHeight <= BOTTOM_TOLERANCE;
    };

    useEffect(() => {
        const marks = scrollMarks({ state });
        const last = lastMarks.current;
        lastMarks.current = marks;
        if (marks.answers > last.answers || marks.waiting !== null || marks.searching) followsThread.current = true;
        const added =
            marks.questions > last.questions ||
            (marks.waiting !== null && marks.waiting !== last.waiting) ||
            (marks.searching && !last.searching) ||
            marks.sources > last.sources;
        if (added || (marks.typed > last.typed && followsThread.current)) scrollToEnd();
    }, [state]);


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
