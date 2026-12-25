import { Monitor, MonitorOff } from "lucide-react";
import {
  useEffectEvent,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type WheelEvent,
} from "react";
import { flushSync } from "react-dom";
import { Button } from "@whisper/ui/components/button";
import { PromptComposer } from "@whisper/ui/components/prompt-composer";
import { ScrollArea } from "@whisper/ui/components/scroll-area";
import { cn } from "@whisper/ui/lib/cn";
import { askFailureNotice } from "@/renderer/shared/agent-failure";
import type { AiModelId } from "@/shared/agent-contract";
import type { AskState } from "@/shared/ask-thread";
import { AiChoiceMenu, useAiPicker } from "@/renderer/shared/ai-picker";
import { FailureNoticeView } from "@/renderer/shared/failure-notice";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { objectKey } from "@/renderer/shared/object-key";
import { useCopied } from "@/renderer/shared/use-copied";
import { RunOnMount } from "@/renderer/shared/run-on-mount";
import {
  insideWindow,
  usePanelFit,
  watchHeight,
} from "@/renderer/shared/window-fit";
import { AskHeader } from "./ask-header";
import { AskSidebar, SIDEBAR_ID } from "./ask-sidebar";
import { ChatsControls } from "./chats-controls";
import { chatsMotion, type ChatsPanel } from "./chats-motion";
import {
  askReducer,
  askStatus,
  contextShown,
  emptyAsk,
  hasResponse,
  interruptsOnEscape,
  isTypingDue,
  shownTurn,
  statusLine,
  type AskAction,
  type AskView,
} from "./ask-state";
import { conversationText, type CopyBlock } from "./ask-text";
import {
  AnswerMessage,
  answerText,
  InterruptedLine,
  ThinkingMessage,
  QuestionMessage,
  StatusLine,
  SummarizedLine,
} from "./ask-thread";
import { ContextRing } from "./context-ring";
import {
  followAfterScroll,
  followingFrom,
  pullsUp,
  questionGoesToTop,
} from "./thread-follow";
import { FAR_FROM_END, ToLatestButton } from "./to-latest-button";

const FRAME =
  "box-border flex w-full cursor-default flex-col pb-2.5 font-sans text-foreground select-none [transform:translate3d(0,0,0)] backface-hidden";

const askViewReducer = (state: AskView, action: AskAction) =>
  askReducer({ state, action });

const scrollMarks = ({ state }: { state: AskView }) => {
  const answers = state.turns.flatMap((typed) => {
    const { answer } = shownTurn({ typed });
    return answer === null ? [] : [answer];
  });
  return {
    firstTurn: state.turns[0]?.turn.id,
    lastTurn: state.turns.at(-1)?.turn.id,
    answers: answers.length,
    done: answers.filter((answer) => answer.done).length,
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
  const [chatsPanel, setChatsPanel] = useState<ChatsPanel>("closed");
  const picker = useAiPicker({ use: "ask" });
  const { copied, markCopied, resetTimer } = useCopied();

  const frame = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const dialogs = useRef<HTMLDivElement>(null);
  const [confirmsDelete, setConfirmsDelete] = useState(false);
  const answerContents = useRef(new Map<number, HTMLDivElement>());
  const follow = useRef(followingFrom({ top: 0 }));
  const lastMarks = useRef(scrollMarks({ state: emptyAsk }));
  const [topTurn, setTopTurn] = useState<number | null>(null);
  const glidingTo = useRef<number | null>(null);
  const lastTick = useRef(0);
  const typingIdle = useRef(true);
  const menuOpen = useRef(false);

  const status = askStatus({ state });
  const line = statusLine({ state });
  const showsResponse = hasResponse({ state });
  const showsChats = chatsPanel === "open";
  const holdsChats = chatsPanel !== "closed";
  const showsThread = showsResponse || holdsChats;

  const { fitTo, makeMenuRoom } = usePanelFit({
    adjust: (content) => window.api.ask.adjustWindowHeight(content),
  });

  useMountEffect(() => {
    if (!frame.current || !panel.current || !thread.current) return;
    return watchHeight({
      frame: frame.current,
      shrinking: [panel.current, thread.current],
      onHeight: fitTo,
    });
  });

  useMountEffect(() => {
    const container = thread.current;
    if (container === null) return;
    const observer = new ResizeObserver(() =>
      container.style.setProperty(
        "--thread-height",
        `${container.clientHeight}px`,
      ),
    );
    observer.observe(container);
    return () => observer.disconnect();
  });

  const focusInput = () => input.current?.focus();

  const focusOnShow = useEffectEvent(() => {
    const selection = window.getSelection();
    const isBusyElsewhere =
      document.activeElement?.closest(
        "input, [data-question-editor], [role=menu], [role=alertdialog]",
      ) != null;
    if (
      menuOpen.current ||
      isBusyElsewhere ||
      (selection && !selection.isCollapsed)
    )
      return;
    focusInput();
  });

  useMountEffect(() => {
    const listener = () => focusOnShow();
    listener();
    window.addEventListener("focus", listener);
    return () => window.removeEventListener("focus", listener);
  });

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

  const askAgain = ({ turnId, text }: { turnId: number; text: string }) => {
    window.api.ask.askAgain({ turnId, text }).catch(() => undefined);
    focusInput();
  };

  const onMenuOpenChange = (open: boolean) => {
    menuOpen.current = open;
  };

  const newChat = () => {
    window.api.ask.newChat().catch(() => undefined);
    focusInput();
  };

  const toggleChats = () => {
    if (document.activeElement?.closest(`#${SIDEBAR_ID}`)) focusInput();
    if (!showsChats) return setChatsPanel("open");
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const widthToAnimate = document.getElementById(SIDEBAR_ID)?.offsetWidth;
    setChatsPanel(
      widthToAnimate && !prefersReducedMotion ? "closing" : "closed",
    );
  };

  const answerWithModel = (model: AiModelId) => {
    window.api.ask.useModel({ model }).catch(() => undefined);
  };

  const toggleScreenCapture = () => {
    const next = !useScreenCapture;
    setUseScreenCapture(next);
    window.api.ask
      .setUseScreenCapture({ useScreenCapture: next })
      .catch(() => undefined);
  };

  const heightAbove = ({ turn }: { turn: number }) => {
    const turns = thread.current?.querySelectorAll<HTMLElement>("[data-turn]");
    return turns?.[turn]?.offsetTop ?? thread.current?.scrollHeight ?? 0;
  };

  const placeQuestion = ({ thread: next }: AskState) => {
    const asked = next.at(-1)?.id;
    if (asked === undefined || asked === state.turns.at(-1)?.turn.id) return;
    const goesToTop = questionGoesToTop({
      shown: state.turns.map(({ turn }) => turn.id),
      next: next.map(({ id }) => id),
      above: heightAbove({ turn: next.length - 1 }),
      viewport: thread.current?.clientHeight ?? 0,
    });
    setTopTurn(goesToTop ? asked : null);
  };

  useIpcEvent({
    channel: "ask:state-update",
    listener: (main) => {
      placeQuestion(main);
      dispatch({ kind: "main-state", state: main });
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
    const frameRequest = requestAnimationFrame((now) => {
      const elapsedMs = Math.max(0, now - lastTick.current);
      lastTick.current = now;
      flushSync(() => dispatch({ kind: "type-next", elapsedMs }));
    });
    return () => cancelAnimationFrame(frameRequest);
  };

  const markGlide = (end: number | null) => {
    glidingTo.current = end;
    thread.current?.parentElement?.toggleAttribute(
      "data-gliding",
      end !== null,
    );
  };

  const scrollToEnd = ({ glides }: { glides: boolean }) => {
    const container = thread.current;
    if (container === null) return;
    const end = container.scrollHeight - container.clientHeight;
    if (!glides && end === glidingTo.current) return;
    const isStill =
      !glides || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    markGlide(isStill ? null : end);
    container.scrollTo({ top: end, behavior: isStill ? "auto" : "smooth" });
    follow.current = followingFrom({ top: container.scrollTop });
  };

  const stopGlide = () => {
    const container = thread.current;
    if (container === null || glidingTo.current === null) return;
    markGlide(null);
    container.scrollTo({ top: container.scrollTop, behavior: "auto" });
    follow.current = {
      follows: false,
      top: container.scrollTop,
      pulledUp: true,
    };
  };

  const goToLatest = () => {
    scrollToEnd({ glides: status === null });
    focusInput();
  };

  const trackScroll = () => {
    const container = thread.current;
    if (container === null) return;
    const { scrollHeight, scrollTop, clientHeight } = container;
    const distance = scrollHeight - scrollTop - clientHeight;
    follow.current = followAfterScroll({
      follow: follow.current,
      top: scrollTop,
      distance,
    });
    if (distance < 1 || !follow.current.follows) markGlide(null);
  };

  const trackPull = ({ up }: { up: boolean }) => {
    follow.current = { ...follow.current, pulledUp: up };
    if (up) stopGlide();
  };

  const trackWheel = (event: WheelEvent) => {
    if (event.deltaY !== 0 && !event.ctrlKey)
      trackPull({ up: event.deltaY < 0 });
  };

  const trackKeys = (event: ReactKeyboardEvent) =>
    trackPull({ up: pullsUp(event) });

  const followThread = () => {
    const marks = scrollMarks({ state });
    const last = lastMarks.current;
    lastMarks.current = marks;
    const isNewTurn =
      marks.firstTurn !== last.firstTurn || marks.lastTurn !== last.lastTurn;
    const changed =
      marks.answers > last.answers ||
      marks.done !== last.done ||
      marks.status !== last.status ||
      marks.failures > last.failures ||
      marks.sources > last.sources ||
      marks.typed > last.typed ||
      marks.thinking > last.thinking;
    if (isNewTurn) {
      markGlide(null);
      scrollToEnd({ glides: topTurn === marks.lastTurn });
    } else if (changed && follow.current.follows) {
      scrollToEnd({ glides: false });
    }
  };

  const runStateEffects = () => {
    const stopTyping = typeNextWords();
    followThread();
    return stopTyping;
  };

  const close = () => {
    focusInput();
    window.api.ask.close().catch(() => undefined);
  };

  const interrupt = () => {
    dispatch({ kind: "interrupt-requested" });
    window.api.ask.interruptStream().catch(() => undefined);
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const inOverlay =
      event.target instanceof Element &&
      event.target.closest("[role=menu], [role=alertdialog]") !== null;
    if (inOverlay) return;
    event.preventDefault();
    if (interruptsOnEscape({ state })) interrupt();
    else close();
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
    const blocks = state.turns.flatMap((typed): CopyBlock[] => {
      const { id, question, answer } = shownTurn({ typed });
      return [
        { kind: "question", text: question },
        ...(answer === null
          ? []
          : [
              {
                kind: "answer" as const,
                text: answerText(answerContents.current.get(id)),
                sources: answer.sources,
              },
            ]),
      ];
    });
    if (status !== null) blocks.push({ kind: "waiting" });
    const text = conversationText({ blocks });
    void navigator.clipboard.writeText(text).then(markCopied, () => undefined);
  };

  return (
    <main ref={frame} className={FRAME} style={insideWindow({ panel: "ask" })}>
      <RunOnMount
        key={`state-${objectKey({ object: state })}`}
        run={runStateEffects}
      />
      {resetTimer}
      <div
        ref={panel}
        data-glass="solid"
        className="relative box-border flex min-h-0 w-full rounded-2xl"
      >
        <div
          inert={confirmsDelete}
          className="flex min-h-0 min-w-0 flex-1 overflow-clip rounded-2xl"
        >
          <ChatsControls
            isOpen={showsChats}
            onToggle={toggleChats}
            onNewChat={newChat}
          />
          {holdsChats && (
            <AskSidebar
              isOpen={showsChats}
              onClosed={() =>
                setChatsPanel((now) => (now === "closing" ? "closed" : now))
              }
              openChatId={state.chat?.id}
              dialogContainer={dialogs}
              menuContainer={frame}
              onChatOpened={focusInput}
              onDeleteDialogChange={setConfirmsDelete}
            />
          )}

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <AskHeader
              besideChats={showsChats}
              hasChat={showsResponse}
              copied={copied}
              onCopy={copyConversation}
              onClose={close}
            />

            <ScrollArea
              viewportRef={thread}
              overflowEdgeThreshold={FAR_FROM_END}
              className={
                showsThread
                  ? cn(
                      "peer flex-1 transition-[min-height] starting:min-h-0",
                      chatsMotion({ isOpen: showsChats }),
                      showsChats && "min-h-60",
                    )
                  : "hidden"
              }
              onScrollCapture={trackScroll}
              onScrollEndCapture={() => markGlide(null)}
              onWheelCapture={trackWheel}
              onKeyDownCapture={trackKeys}
            >
              <div
                className={cn(
                  "relative box-border flex flex-col gap-4 text-body select-text contain-inline-size",
                  showsResponse && "px-4 pt-3 pb-3",
                )}
              >
                {holdsChats && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 grid h-60 place-items-center">
                    {!showsResponse && (
                      <p className="m-0 text-small text-muted-foreground select-none">
                        Ask anything to start a new chat
                      </p>
                    )}
                  </div>
                )}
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
                  const isLast = typed === state.turns.at(-1);
                  const retry = isLast
                    ? () => askAgain({ turnId: id, text: question })
                    : undefined;
                  const notice =
                    failure === null ? null : askFailureNotice(failure);
                  const retriesInAnswer =
                    !interrupted && notice?.action !== "retry";
                  return (
                    <div
                      key={id}
                      data-turn={id}
                      className={cn(
                        "flex flex-col gap-4",
                        id === topTurn &&
                          "min-h-[calc(var(--thread-height)---spacing(6))]",
                      )}
                    >
                      {typed.turn.summarizedBefore && <SummarizedLine />}
                      <QuestionMessage
                        text={question}
                        screenshot={screenshot}
                        dropsLater={!isLast}
                        onAskAgain={({ text }) =>
                          askAgain({ turnId: id, text })
                        }
                      />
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
                          parts={answer.parts}
                          typing={answer.typing}
                          done={answer.done}
                          sources={answer.sources}
                          links={answer.links}
                          contentRef={registerAnswer}
                          onRetry={retriesInAnswer ? retry : undefined}
                        />
                      )}
                      {interrupted && <InterruptedLine onRetry={retry} />}
                      {notice !== null && (
                        <FailureNoticeView
                          className="mb-2.5"
                          notice={notice}
                          onNewChat={newChat}
                          onRetry={retry}
                        />
                      )}
                      {isLast && line !== null && <StatusLine text={line} />}
                    </div>
                  );
                })}
                <output className="sr-only">{status ?? ""}</output>
              </div>
            </ScrollArea>
            {showsThread && <ToLatestButton onClick={goToLatest} />}

            <div
              className={cn(
                "box-border shrink-0 px-4 pt-3 pb-3",
                showsThread && "border-t border-border",
              )}
            >
              <PromptComposer
                label="Ask anything"
                placeholder="Ask anything"
                allowEmpty
                inputRef={input}
                status={interruptsOnEscape({ state }) ? "streaming" : "idle"}
                onStop={interrupt}
                onSubmit={send}
                className="rounded-none bg-transparent p-0 shadow-none has-[textarea:focus-visible]:ring-0 has-[textarea:focus-visible]:ring-offset-0"
                tools={
                  <div className="-ms-2 flex min-w-0 items-center gap-1">
                    <AiChoiceMenu
                      picker={picker}
                      use="ask"
                      chatChoice={state.chat?.ai}
                      onModelSaved={answerWithModel}
                      makeRoom={makeMenuRoom}
                      onOpenChange={onMenuOpenChange}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-pressed={useScreenCapture}
                      className="font-sans not-aria-pressed:text-muted-foreground aria-pressed:bg-toggle-on aria-pressed:text-toggle-on-foreground aria-pressed:hover:not-data-disabled:bg-toggle-on-hover"
                      onClick={toggleScreenCapture}
                    >
                      {useScreenCapture ? (
                        <Monitor
                          data-icon="inline-start"
                          className="text-current"
                        />
                      ) : (
                        <MonitorOff data-icon="inline-start" />
                      )}
                      Use Screen
                    </Button>
                    {state.chat !== null && (
                      <ContextRing
                        context={contextShown({ chat: state.chat })}
                      />
                    )}
                  </div>
                }
              />
            </div>
          </div>
        </div>
        <div
          ref={dialogs}
          className="pointer-events-none absolute inset-0 z-20 rounded-2xl contain-paint"
        />
      </div>
    </main>
  );
}
