import type {
  AskAnswer,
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
};

export type AskAction =
  | { kind: "main-state"; state: AskState; apiBaseUrl: string }
  | ({ kind: "screenshot" } & AskScreenshot)
  | { kind: "type-next"; words: number }
  | { kind: "analyze-elapsed" }
  | { kind: "interrupt-requested" }
  | { kind: "close" };

export const emptyAsk: AskView = {
  turns: [],
  showTextInput: true,
  analyzing: null,
};

const TYPING_INTERVAL_MS = 4;

export function wordsDue({ elapsedMs }: { elapsedMs: number }): number {
  return Math.max(1, Math.floor(elapsedMs / TYPING_INTERVAL_MS));
}

const DEFAULT_API_BASE_URL = "https://www.app-whisper.com";

export function streamErrorText({
  error,
  apiBaseUrl,
}: {
  error: string;
  apiBaseUrl: string;
}): string {
  if (!/429|too many requests/i.test(error)) return "Something went wrong.";
  const pricingUrl = `${(apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/$/, "")}/pricing`;
  return `**Daily limit reached**\n\nYou've used all your free responses for today.\n\n[Upgrade to Pro](${pricingUrl}) for unlimited responses.`;
}

function answerText({
  answer,
  apiBaseUrl,
}: {
  answer: AskAnswer;
  apiBaseUrl: string;
}): string {
  switch (answer.kind) {
    case "waiting":
      return "";
    case "streaming":
    case "done":
    case "interrupted":
      return answer.text;
    case "failed": {
      const failure = streamErrorText({ error: answer.error, apiBaseUrl });
      return answer.text === "" ? failure : `${answer.text}\n\n${failure}`;
    }
  }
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
  apiBaseUrl,
}: {
  state: AskView;
  main: AskState;
  apiBaseUrl: string;
}): AskView {
  const typed = new Map(state.turns.map((turn) => [turn.turn.id, turn]));
  const turns = main.thread.map((turn): TypedTurn => {
    const before = typed.get(turn.id);
    return {
      turn,
      screenshot: before?.screenshot ?? null,
      text: answerText({ answer: turn.answer, apiBaseUrl }),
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
      return applyMainState({
        state,
        main: action.state,
        apiBaseUrl: action.apiBaseUrl,
      });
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

export type ShownTurn = {
  id: number;
  question: string;
  screenshot: ScreenshotData | null;
  answer: ShownAnswer | null;
  interrupted: boolean;
};

const NO_CITATIONS: Citation[] = [];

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

export function askQuestion({ state }: { state: AskView }): string {
  return state.turns.at(-1)?.turn.question ?? "";
}

const isSearching = (answer: AskAnswer | undefined): boolean =>
  answer?.kind === "streaming" && answer.searching;

const waitsForText = (answer: AskAnswer | undefined): boolean =>
  answer?.kind === "waiting" ||
  (answer?.kind === "streaming" && answer.text === "");

export type AskHeader = {
  label: "Searching" | "Analyze" | "Thinking" | "AI Response";
  icon: "globe" | "brain" | "sparkles";
  pulsing: boolean;
  dots: boolean;
};

export function askHeader({ state }: { state: AskView }): AskHeader {
  const answer = latestAnswer({ state });
  const searching = isSearching(answer);
  const analyzing = state.analyzing !== null;
  const waitingForText = waitsForText(answer);
  const label = searching
    ? "Searching"
    : analyzing
      ? "Analyze"
      : waitingForText
        ? "Thinking"
        : "AI Response";
  return {
    label,
    icon: searching
      ? "globe"
      : analyzing || waitingForText
        ? "brain"
        : "sparkles",
    pulsing: label !== "AI Response",
    dots: analyzing || waitingForText || searching,
  };
}

export type SearchStatus = {
  label: string;
  query: string;
  shiny: "label" | "query";
};

function searchStatus({ queries }: { queries: string[] }): SearchStatus {
  if (queries.length === 0)
    return { label: "Searching the web...", query: "", shiny: "label" };
  return {
    label:
      queries.length > 1
        ? "Searching the web for multiple queries"
        : "Searching the web for",
    query: ` ${queries.join(", ")}`,
    shiny: "query",
  };
}

export function askIndicators({ state }: { state: AskView }): {
  search: SearchStatus | null;
  waiting: "loading" | "streaming" | null;
} {
  const answer = latestAnswer({ state });
  if (answer?.kind === "waiting") return { search: null, waiting: "loading" };
  if (answer?.kind !== "streaming") return { search: null, waiting: null };
  if (answer.searching)
    return {
      search: searchStatus({ queries: answer.searchQueries }),
      waiting: null,
    };
  return { search: null, waiting: answer.text === "" ? "streaming" : null };
}
