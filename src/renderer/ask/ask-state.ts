import type { AgentFailureCode } from "@/shared/agent-contract";
import type {
  AskActivity,
  AskAnswer,
  AskChat,
  AskScreenshot,
  AskState,
  AskStep,
  AskTurn,
  Citation,
} from "@/shared/ask-thread";
import type { ScreenshotData } from "@/shared/ipc-types";

export type TypedTurn = {
  turn: AskTurn;
  screenshot: ScreenshotData | null;
  text: string;
  shown: number;
  owed: number;
  stopped: boolean;
};

export type AskView = {
  turns: TypedTurn[];
  chat: AskChat | null;
};

export type AskAction =
  | { kind: "main-state"; state: AskState }
  | ({ kind: "screenshot" } & AskScreenshot)
  | { kind: "type-next"; elapsedMs: number }
  | { kind: "interrupt-requested" };

export const emptyAsk: AskView = {
  turns: [],
  chat: null,
};

type Pace = { catchUpMs: number; slowestPerMs: number };

const WHILE_STREAMING: Pace = { catchUpMs: 200, slowestPerMs: 0.08 };
const ONCE_FINISHED: Pace = { catchUpMs: 90, slowestPerMs: 0.16 };

export function charsDue({
  waiting,
  elapsedMs,
  pace,
}: {
  waiting: number;
  elapsedMs: number;
  pace: Pace;
}): number {
  const shareOfWaiting = 1 - Math.exp(-elapsedMs / pace.catchUpMs);
  return Math.max(waiting * shareOfWaiting, elapsedMs * pace.slowestPerMs);
}

function answerText({ answer }: { answer: AskAnswer }): string {
  return answer.kind === "waiting" ? "" : answer.text;
}

const isTyping = ({ shown, text, stopped }: TypedTurn): boolean =>
  !stopped && shown < text.length;

export const isTypingDue = ({ state }: { state: AskView }): boolean =>
  state.turns.some(isTyping);

const wordAhead = /\s*\S+/y;

function endOfNextWord({ text, from }: { text: string; from: number }): number {
  wordAhead.lastIndex = from;
  return wordAhead.test(text) ? wordAhead.lastIndex : text.length;
}

function typeOn({
  typed,
  elapsedMs,
}: {
  typed: TypedTurn;
  elapsedMs: number;
}): TypedTurn {
  if (!isTyping(typed)) return typed;
  const { text, turn } = typed;
  const pace = isFinished(turn.answer) ? ONCE_FINISHED : WHILE_STREAMING;
  const waiting = text.length - typed.shown;
  let owed = typed.owed + charsDue({ waiting, elapsedMs, pace });
  let shown = typed.shown;
  while (shown < text.length) {
    const end = endOfNextWord({ text, from: shown });
    if (end - shown > owed) break;
    owed -= end - shown;
    shown = end;
  }
  return { ...typed, shown, owed: shown < text.length ? owed : 0 };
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
    const text = answerText({ answer: turn.answer });
    const alreadyRead = isFinished(turn.answer) ? text.length : 0;
    return {
      turn,
      screenshot: before?.screenshot ?? null,
      text,
      shown: before?.shown ?? alreadyRead,
      owed: before?.owed ?? 0,
      stopped: before?.stopped ?? false,
    };
  });
  return { turns, chat: main.chat };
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
    case "type-next":
      return {
        ...state,
        turns: state.turns.map((typed) =>
          typeOn({ typed, elapsedMs: action.elapsedMs }),
        ),
      };
    case "interrupt-requested":
      return {
        ...state,
        turns: state.turns.map((typed) =>
          isTyping(typed) ? { ...typed, stopped: true } : typed,
        ),
      };
  }
}

const isFinished = ({ kind }: AskAnswer): boolean =>
  kind === "done" || kind === "interrupted" || kind === "failed";

export type ShownPart =
  | { kind: "text"; at: number; text: string }
  | {
      kind: "steps";
      at: number;
      steps: AskStep[];
      live: AskActivity | null;
    };

export type ShownAnswer = {
  parts: ShownPart[];
  typing: boolean;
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

const THINKING: AskActivity = { kind: "thinking" };

const isTool = ({ kind }: AskActivity): boolean =>
  kind !== "thinking" && kind !== "summarizing";

function shownThinking({ typed }: { typed: TypedTurn }): ShownThinking | null {
  const { answer } = typed.turn;
  if (answer.kind === "waiting") return null;
  const text = answer.thinking.trim();
  if (text === "") return null;
  return {
    text,
    durationMs: answer.thinkingMs,
    live:
      answer.kind === "streaming" &&
      answer.text === "" &&
      answer.steps.length === 0 &&
      !(answer.activity !== null && isTool(answer.activity)) &&
      !typed.stopped,
  };
}

function liveActivity({ typed }: { typed: TypedTurn }): AskActivity | null {
  const { turn, text, shown, stopped } = typed;
  if (turn.answer.kind !== "streaming" || stopped || shown < text.length)
    return null;
  return turn.answer.activity ?? THINKING;
}

function shownParts({ typed }: { typed: TypedTurn }): ShownPart[] {
  const { turn, text, shown } = typed;
  const steps = turn.answer.kind === "waiting" ? [] : turn.answer.steps;
  const live = liveActivity({ typed });
  const offsets = [...new Set(steps.map(({ at }) => at))].filter(
    (at) => at <= shown,
  );
  if (live !== null && isTool(live) && !offsets.includes(text.length))
    offsets.push(text.length);

  const parts: ShownPart[] = [];
  const addText = ({ from, to }: { from: number; to: number }) => {
    const part = text.slice(from, to);
    if (part.trim() !== "") parts.push({ kind: "text", at: from, text: part });
  };
  let from = 0;
  for (const at of offsets) {
    addText({ from, to: at });
    parts.push({
      kind: "steps",
      at,
      steps: steps.filter((step) => step.at === at),
      live: at === text.length ? live : null,
    });
    from = at;
  }
  addText({ from, to: shown });
  return parts;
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
  const parts = shownParts({ typed });
  return {
    id: turn.id,
    question: turn.question,
    screenshot,
    thinking: shownThinking({ typed }),
    answer:
      parts.length === 0 && text === ""
        ? null
        : {
            parts,
            typing: !done && parts.at(-1)?.kind !== "steps",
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
  const answer = latestAnswer({ state })?.kind;
  return (
    answer === "waiting" || answer === "streaming" || isTypingDue({ state })
  );
}

export function hasResponse({ state }: { state: AskView }): boolean {
  return state.turns.length > 0;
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

export function askStatus({ state }: { state: AskView }): string | null {
  const answer = latestAnswer({ state });
  if (answer?.kind === "waiting") return activityText({ activity: THINKING });
  if (answer?.kind !== "streaming") return null;
  const activity = answer.activity ?? (answer.text === "" ? THINKING : null);
  if (activity === null) return null;
  const thinkingShown =
    answer.text === "" &&
    answer.steps.length === 0 &&
    answer.thinking.trim() !== "";
  if (activity.kind === "thinking" && thinkingShown) return null;
  return activityText({ activity });
}

export function statusLine({ state }: { state: AskView }): string | null {
  const typed = state.turns.at(-1);
  if (typed === undefined) return null;
  const { answer } = typed.turn;
  if (answer.kind === "streaming" && answer.activity && isTool(answer.activity))
    return null;
  const last = shownParts({ typed }).at(-1);
  if (last?.kind === "steps" && last.live !== null) return null;
  return askStatus({ state });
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
    label: `Chat memory ${percent}% full`,
    text: `${tokenCount.format(Math.min(tokens, limit))} of ${tokenCount.format(limit)} tokens used. When it fills up, earlier messages are summarized.`,
    nearFull: used >= NEAR_FULL,
  };
}
