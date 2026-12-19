import { Monitor } from "lucide-react";
import { Fragment, useEffectEvent, useReducer, useRef, useState } from "react";
import { Button } from "@whisper/ui/components/button";
import { PromptComposer } from "@whisper/ui/components/prompt-composer";
import { ScrollArea } from "@whisper/ui/components/scroll-area";
import { cn } from "@whisper/ui/lib/cn";
import { askFailureNotice } from "@/renderer/shared/agent-failure";
import { AiChoiceMenu, useAiPicker } from "@/renderer/shared/ai-picker";
import { FailureNoticeView } from "@/renderer/shared/failure-notice";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { objectKey } from "@/renderer/shared/object-key";
import { ResetAfter } from "@/renderer/shared/reset-after";
import { RunOnMount } from "@/renderer/shared/run-on-mount";
import { AskHeader } from "./ask-header";
import {
  askHeader,
  askReducer,
  askStatus,
  choiceLocked,
  closesOnEscape,
  contextShown,
  emptyAsk,
  hasResponse,
  interruptsOnEscape,
  isTypingDue,
  shownTurn,
  wordsDue,
  type AskAction,
  type AskView,
} from "./ask-state";
import {
  askWindowHeight,
  conversationText,
  growsWindow,
  type CopyBlock,
} from "./ask-text";
import {
  AnswerMessage,
  InterruptedLine,
  ThinkingMessage,
  QuestionMessage,
  StatusLine,
  SummarizedLine,
} from "./ask-thread";
import { ContextRing } from "./context-ring";

const PANEL =
  "relative box-border flex h-full max-h-160 w-full flex-col rounded-2xl";

const ANALYZE_MS = 800;
const COPIED_FOR_MS = 1500;
const FIRST_HEIGHT_DELAY_MS = 300;
const BOTTOM_TOLERANCE = 24;
const MODEL_MENU_ROOM = 360;

const askViewReducer = (state: AskView, action: AskAction) =>
  askReducer({ state, action });

const scrollMarks = ({ state }: { state: AskView }) => {
  const answers = state.turns.flatMap((typed) => {
    const { answer } = shownTurn({ typed });
    return answer === null ? [] : [answer];
  });
  return {
    questions: state.turns.length,
    answers: answers.length,
    sources: answers.filter((answer) => answer.sources !== null).length,
    typed: state.turns.reduce((total, typed) => total + typed.shown, 0),
    thinking: state.turns.reduce(
      (total, typed) =>
        total + (shownTurn({ typed }).thinking?.text.length ?? 0),
      0,
    ),
    status: askStatus({ state }),
    failures: state.turns.filter((typed) => shownTurn({ typed }).failure)
      .length,
  };
};

export function AskWindow() {
  const [state, dispatch] = useReducer(askViewReducer, emptyAsk);
  const [useScreenCapture, setUseScreenCapture] = useState(true);
  const picker = useAiPicker({ use: "ask" });
  const [copied, setCopied] = useState(false);

  const panel = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const answerContents = useRef(new Map<number, HTMLDivElement>());
  const heightThrottled = useRef(false);
  const followsThread = useRef(true);
  const lastMarks = useRef(scrollMarks({ state: emptyAsk }));
  const lastTick = useRef(0);
  const typingIdle = useRef(true);
  const menuOpen = useRef(false);

  const status = askStatus({ state });
  const locked = choiceLocked({ state });
  const showsResponse = hasResponse({ state });

  const adjustHeight = () => {
    if (panel.current === null) return;
    const contentHeight = panel.current.scrollHeight;
    const height = menuOpen.current
      ? contentHeight + MODEL_MENU_ROOM
      : askWindowHeight({ contentHeight });
    window.api.ask.adjustWindowHeight({ height }).catch(() => undefined);
  };

  const adjustHeightThrottled = () => {
    if (heightThrottled.current) return;
    heightThrottled.current = true;
    requestAnimationFrame(() => {
      adjustHeight();
      heightThrottled.current = false;
    });
  };

  useMountEffect(() => {
    const first = setTimeout(() => adjustHeight(), FIRST_HEIGHT_DELAY_MS);
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const contentHeight = entry.contentRect.height;
        if (growsWindow({ contentHeight, windowHeight: window.innerHeight })) {
          window.api.ask
            .adjustWindowHeight({ height: askWindowHeight({ contentHeight }) })
            .catch(() => undefined);
        }
      }
    });
    if (panel.current !== null) observer.observe(panel.current);
    return () => {
      clearTimeout(first);
      observer.disconnect();
    };
  });

  const focusInput = () => requestAnimationFrame(() => input.current?.focus());

  useMountEffect(() => {
    window.api.ask
      .setUseScreenCapture({ useScreenCapture: true })
      .catch(() => undefined);
  });

  const send = ({ text: typed }: { text: string }) => {
    const text = typed.trim() || "Assist me";
    window.api.ask
      .sendQuestion({ text, useScreenCapture })
      .catch(() => undefined);
  };

  const onMenuOpenChange = (open: boolean) => {
    menuOpen.current = open;
    adjustHeight();
  };

  const newChat = () => {
    window.api.ask.newChat().catch(() => undefined);
    focusInput();
  };

  const toggleScreenCapture = () => {
    const next = !useScreenCapture;
    setUseScreenCapture(next);
    window.api.ask
      .setUseScreenCapture({ useScreenCapture: next })
      .catch(() => undefined);
  };

  useIpcEvent({
    channel: "ask:state-update",
    listener: (main) => {
      dispatch({ kind: "main-state", state: main });
      if (main.showTextInput) focusInput();
    },
  });

  useIpcEvent({
    channel: "ask:screenshot",
    listener: (shot) => dispatch({ kind: "screenshot", ...shot }),
  });

  const typingDue = isTypingDue({ state });
  const typeNextWords = () => {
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
      dispatch({
        kind: "type-next",
        words: wordsDue({ elapsedMs: now - lastTick.current }),
      });
      lastTick.current = now;
    }, 0);
    return () => clearTimeout(timer);
  };

  const scrollToEnd = () =>
    requestAnimationFrame(() => {
      if (thread.current !== null)
        thread.current.scrollTop = thread.current.scrollHeight;
    });

  const trackScroll = () => {
    const container = thread.current;
    if (container === null) return;
    followsThread.current =
      container.scrollHeight - container.scrollTop - container.clientHeight <=
      BOTTOM_TOLERANCE;
  };

  const followThread = () => {
    const marks = scrollMarks({ state });
    const last = lastMarks.current;
    lastMarks.current = marks;
    if (marks.answers > last.answers || marks.status !== null)
      followsThread.current = true;
    const added =
      marks.questions > last.questions ||
      (marks.status !== null && marks.status !== last.status) ||
      marks.failures > last.failures ||
      marks.sources > last.sources;
    const grew = marks.typed > last.typed || marks.thinking > last.thinking;
    if (added || (grew && followsThread.current)) scrollToEnd();
  };

  const runStateEffects = () => {
    adjustHeightThrottled();
    const stopTyping = typeNextWords();
    followThread();
    return stopTyping;
  };

  const close = () => {
    dispatch({ kind: "close" });
    if (!state.showTextInput) focusInput();
    window.api.ask.close().catch(() => undefined);
  };

  const interrupt = () => {
    dispatch({ kind: "interrupt-requested" });
    window.api.ask.interruptStream().catch(() => undefined);
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    const inMenu =
      event.target instanceof Element &&
      event.target.closest("[role=menu]") !== null;
    if (inMenu) return;
    event.preventDefault();
    if (interruptsOnEscape({ state })) interrupt();
    else if (closesOnEscape({ state })) close();
  });

  useMountEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  });

  const registerAnswer = ({
    id,
    element,
  }: {
    id: number;
    element: HTMLDivElement | null;
  }) => {
    if (element === null) answerContents.current.delete(id);
    else answerContents.current.set(id, element);
  };

  const copyConversation = () => {
    if (copied) return;
    const blocks = state.turns.flatMap((typed): CopyBlock[] => {
      const { id, question, answer } = shownTurn({ typed });
      return [
        { kind: "question", text: question },
        ...(answer === null
          ? []
          : [
              {
                kind: "answer" as const,
                text: answerContents.current.get(id)?.textContent ?? "",
                sources: answer.sources,
              },
            ]),
      ];
    });
    if (status !== null) blocks.push({ kind: "waiting" });
    const text = conversationText({ blocks });
    void navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      () => undefined,
    );
  };

  return (
    <div className="block h-full w-full cursor-default font-sans text-foreground select-none [transform:translate3d(0,0,0)] backface-hidden will-change-[transform,opacity]">
      <RunOnMount
        key={`state-${objectKey({ object: state })}`}
        run={runStateEffects}
      />
      {state.analyzing !== null && (
        <ResetAfter
          key={`analyzing-${state.analyzing}`}
          ms={ANALYZE_MS}
          onElapsed={() => dispatch({ kind: "analyze-elapsed" })}
        />
      )}
      {copied && (
        <ResetAfter ms={COPIED_FOR_MS} onElapsed={() => setCopied(false)} />
      )}
      <div ref={panel} data-glass className={PANEL}>
        <AskHeader
          visible={showsResponse}
          header={askHeader({ state })}
          copied={copied}
          onCopy={copyConversation}
          onNewChat={newChat}
          onClose={close}
        />

        <ScrollArea
          viewportRef={thread}
          className={showsResponse ? "min-h-0 flex-1" : "hidden"}
          viewportClassName="max-h-112.5"
          onScrollCapture={trackScroll}
        >
          <div className="flex flex-col gap-4 px-4 pt-3 pb-3 text-body select-text contain-inline-size">
            {state.turns.map((typed) => {
              const {
                id,
                question,
                screenshot,
                thinking,
                answer,
                interrupted,
                failure,
              } = shownTurn({ typed });
              return (
                <Fragment key={id}>
                  {typed.turn.summarizedBefore && <SummarizedLine />}
                  <QuestionMessage text={question} screenshot={screenshot} />
                  {thinking !== null && (
                    <ThinkingMessage
                      text={thinking.text}
                      live={thinking.live}
                      durationMs={thinking.durationMs}
                    />
                  )}
                  {answer !== null && (
                    <AnswerMessage
                      id={id}
                      text={answer.text}
                      done={answer.done}
                      sources={answer.sources}
                      links={answer.links}
                      contentRef={registerAnswer}
                    />
                  )}
                  {interrupted && <InterruptedLine />}
                  {failure !== null && (
                    <FailureNoticeView
                      className="mb-2.5"
                      notice={askFailureNotice(failure)}
                      onNewChat={newChat}
                    />
                  )}
                </Fragment>
              );
            })}
            {status !== null && <StatusLine text={status} />}
            <output className="sr-only">{status ?? ""}</output>
          </div>
        </ScrollArea>

        <div
          className={
            state.showTextInput
              ? cn(
                  "box-border shrink-0 px-4 pt-3 pb-3",
                  showsResponse && "border-t border-border",
                )
              : "hidden"
          }
        >
          <PromptComposer
            label="Ask anything"
            placeholder="Ask anything"
            allowEmpty
            inputRef={input}
            status={interruptsOnEscape({ state }) ? "streaming" : "idle"}
            onStop={interrupt}
            onSubmit={send}
            className="rounded-none bg-transparent p-0 shadow-none has-[textarea:focus-visible]:ring-0"
            tools={
              <div className="-ms-2 flex min-w-0 items-center gap-1">
                <AiChoiceMenu
                  picker={picker}
                  use="ask"
                  chatChoice={state.chat?.ai}
                  locked={locked}
                  onOpenChange={onMenuOpenChange}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={useScreenCapture}
                  className="font-sans aria-pressed:bg-primary/15 aria-pressed:[&_svg]:text-primary"
                  onClick={toggleScreenCapture}
                >
                  <Monitor data-icon="inline-start" />
                  Use Screen
                </Button>
                {state.chat !== null && (
                  <ContextRing context={contextShown({ chat: state.chat })} />
                )}
              </div>
            }
          />
        </div>
      </div>
    </div>
  );
}
