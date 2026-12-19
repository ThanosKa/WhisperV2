import type { AgentFailureCode } from "@/shared/agent-contract";
import type {
  AskActivity,
  AskAnswer,
  AskChat,
  AskScreenshot,
  AskState,
  AskTurn,
  Citation,
} from "@/shared/ask-thread";
import type { ScreenshotData } from "@/shared/ipc-types";

export type TypedTurn = {
  turn: AskTurn;
  screenshot: ScreenshotData | null;
  text: string;
  shown: number;
  stopped: boolean;
};

export type AskView = {
  turns: TypedTurn[];
  showTextInput: boolean;
  analyzing: number | null;
  chat: AskChat | null;
};

export type AskAction =
  | { kind: "main-state"; state: AskState }
  | ({ kind: "screenshot" } & AskScreenshot)
  | { kind: "type-next"; words: number }
  | { kind: "analyze-elapsed" }
  | { kind: "interrupt-requested" }
  | { kind: "close" };

export const emptyAsk: AskView = {
  turns: [],
  showTextInput: true,
  analyzing: null,
  chat: null,
};

const TYPING_INTERVAL_MS = 4;

export function wordsDue({ elapsedMs }: { elapsedMs: number }): number {
  return Math.max(1, Math.floor(elapsedMs / TYPING_INTERVAL_MS));
}

function answerText({ answer }: { answer: AskAnswer }): string {
  return answer.kind === "waiting" ? "" : answer.text;
}

const isTyping = ({ shown, text, stopped }: TypedTurn): boolean =>
  !stopped && shown < text.length;

export const isTypingDue = ({ state }: { state: AskView }): boolean =>
  state.turns.some(isTyping);

function typeNextWord(typed: TypedTurn): TypedTurn {
  if (!isTyping(typed)) return typed;
  const nextSpace = typed.text.indexOf(" ", typed.shown + 1);
  return {
    ...typed,
    shown: nextSpace === -1 ? typed.text.length : nextSpace,
  };
}

function applyMainState({
  state,
  main,
}: {
  state: AskView;
  main: AskState;
}): AskView {
  const typed = new Map(state.turns.map((turn) => [turn.turn.id, turn]));
  const turns = main.thread.map((turn): TypedTurn => {
    const before = typed.get(turn.id);
    return {
      turn,
      screenshot: before?.screenshot ?? null,
      text: answerText({ answer: turn.answer }),
      shown: before?.shown ?? 0,
      stopped: before?.stopped ?? false,
    };
  });
  const newest = main.thread.at(-1);
  const asked = newest !== undefined && !typed.has(newest.id);
  return {
    turns,
    showTextInput: main.showTextInput,
    analyzing: asked ? newest.id : state.analyzing,
    chat: main.chat,
  };
}

export function askReducer({
  state,
  action,
}: {
  state: AskView;
  action: AskAction;
}): AskView {
  switch (action.kind) {
    case "main-state":
      return applyMainState({ state, main: action.state });
    case "screenshot":
      return {
        ...state,
        turns: state.turns.map((typed) =>
          typed.turn.id === action.turnId
            ? { ...typed, screenshot: action.screenshot }
            : typed,
        ),
      };
    case "type-next": {
      let turns = state.turns;
      for (let word = 0; word < action.words; word++)
        turns = turns.map(typeNextWord);
      return { ...state, turns };
    }
    case "analyze-elapsed":
      return { ...state, analyzing: null };
    case "interrupt-requested":
      return {
        ...state,
        turns: state.turns.map((typed) =>
          isTyping(typed) ? { ...typed, stopped: true } : typed,
        ),
      };
    case "close":
      return emptyAsk;
  }
}

const isFinished = ({ kind }: AskAnswer): boolean =>
  kind === "done" || kind === "interrupted" || kind === "failed";

export type ShownAnswer = {
  text: string;
  done: boolean;
  sources: Citation[] | null;
  links: Citation[];
};

export type ShownThinking = {
  text: string;
  live: boolean;
  durationMs: number | null;
};

export type ShownTurn = {
  id: number;
  question: string;
  screenshot: ScreenshotData | null;
  thinking: ShownThinking | null;
  answer: ShownAnswer | null;
  interrupted: boolean;
  failure: AgentFailureCode | null;
};

const NO_CITATIONS: Citation[] = [];

function shownThinking({ typed }: { typed: TypedTurn }): ShownThinking | null {
  const { answer } = typed.turn;
  if (answer.kind === "waiting" || answer.thinking === "") return null;
  return {
    text: answer.thinking,
    durationMs: answer.thinkingMs,
    live: answer.kind === "streaming" && answer.text === "" && !typed.stopped,
  };
}

export function shownTurn({ typed }: { typed: TypedTurn }): ShownTurn {
  const { turn, screenshot, text, shown, stopped } = typed;
  const { answer } = turn;
  const done = stopped || (isFinished(answer) && shown >= text.length);
  const citations =
    answer.kind === "done" ||
    answer.kind === "interrupted" ||
    answer.kind === "failed"
      ? answer.citations
      : NO_CITATIONS;
  return {
    id: turn.id,
    question: turn.question,
    screenshot,
    thinking: shownThinking({ typed }),
    answer:
      text === ""
        ? null
        : {
            text: text.slice(0, shown),
            done,
            sources: citations.length > 0 ? citations : null,
            links: done ? citations : NO_CITATIONS,
          },
    interrupted: done && (stopped || answer.kind === "interrupted"),
    failure: answer.kind === "failed" && done ? answer.code : null,
  };
}

const latestAnswer = ({ state }: { state: AskView }): AskAnswer | undefined =>
  state.turns.at(-1)?.turn.answer;

export function interruptsOnEscape({ state }: { state: AskView }): boolean {
  return (
    latestAnswer({ state })?.kind === "streaming" || isTypingDue({ state })
  );
}

export function hasResponse({ state }: { state: AskView }): boolean {
  const answer = latestAnswer({ state });
  return (
    answer !== undefined &&
    !(answer.kind === "interrupted" && answer.text === "")
  );
}

export function closesOnEscape({ state }: { state: AskView }): boolean {
  return !hasResponse({ state });
}

const waitsForText = (answer: AskAnswer | undefined): boolean =>
  answer?.kind === "waiting" ||
  (answer?.kind === "streaming" && answer.text === "");

export type AskHeader = {
  label: "Analyze" | "Thinking" | "AI Response";
  icon: "brain" | "sparkles";
  pulsing: boolean;
  dots: boolean;
};

export function askHeader({ state }: { state: AskView }): AskHeader {
  const label =
    state.analyzing !== null
      ? "Analyze"
      : waitsForText(latestAnswer({ state }))
        ? "Thinking"
        : "AI Response";
  return {
    label,
    icon: label === "AI Response" ? "sparkles" : "brain",
    pulsing: label !== "AI Response",
    dots: label !== "AI Response",
  };
}

export function activityText({ activity }: { activity: AskActivity }): string {
  switch (activity.kind) {
    case "thinking":
      return "Thinking…";
    case "summarizing":
      return "Summarizing earlier messages…";
    case "web_search":
      return "Searching the web…";
    case "web_fetch":
      return "Reading a page…";
    case "searching_conversations":
      return "Searching your conversations…";
    case "reading_conversation":
      return `Reading ${activity.title}…`;
  }
}

const THINKING: AskActivity = { kind: "thinking" };

export function askStatus({ state }: { state: AskView }): string | null {
  const answer = latestAnswer({ state });
  if (answer?.kind === "waiting") return activityText({ activity: THINKING });
  if (answer?.kind !== "streaming") return null;
  const activity = answer.activity ?? (answer.text === "" ? THINKING : null);
  if (activity === null) return null;
  const thinkingShown = answer.text === "" && answer.thinking !== "";
  if (activity.kind === "thinking" && thinkingShown) return null;
  return activityText({ activity });
}

const NEAR_FULL = 0.8;

export type ContextShown = {
  percent: number;
  label: string;
  text: string;
  nearFull: boolean;
};

const tokenCount = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 0,
});

export function contextShown({ chat }: { chat: AskChat }): ContextShown {
  const { tokens, limit } = chat.context;
  const used = tokens / limit;
  const percent = Math.min(100, Math.floor(Math.round(used * 10_000) / 100));
  return {
    percent,
    label: `Context ${percent}% full`,
    text: `${percent}% · ${tokenCount.format(Math.min(tokens, limit))} / ${tokenCount.format(limit)}`,
    nearFull: used >= NEAR_FULL,
  };
}

export const choiceLocked = ({ state }: { state: AskView }): boolean =>
  state.turns.length > 0;
