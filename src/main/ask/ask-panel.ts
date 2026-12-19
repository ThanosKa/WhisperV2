import type { AskAnswer, AskChat, AskState } from "@/shared/ask-thread";

export const emptyPanel: AskState = {
  thread: [],
  showTextInput: true,
  chat: null,
};

export type PanelChange =
  | { kind: "asked"; turnId: number; question: string }
  | { kind: "answered"; turnId: number; answer: AskAnswer }
  | { kind: "stopped"; turnId: number }
  | { kind: "summarized"; turnId: number }
  | { kind: "input-shown" }
  | { kind: "input-toggled" }
  | { kind: "chat"; chat: AskChat | null }
  | { kind: "cleared" };

function stoppedAnswer(answer: AskAnswer): AskAnswer {
  switch (answer.kind) {
    case "waiting":
      return {
        kind: "interrupted",
        text: "",
        thinking: "",
        thinkingMs: null,
        citations: [],
      };
    case "streaming":
      return {
        kind: "interrupted",
        text: answer.text,
        thinking: answer.thinking,
        thinkingMs: answer.thinkingMs,
        citations: answer.citations,
      };
    case "done":
    case "interrupted":
    case "failed":
      return answer;
    default: {
      const _exhaustive: never = answer;
      return _exhaustive;
    }
  }
}

function withTurnAnswer({
  panel,
  turnId,
  answerOf,
  showTextInput,
}: {
  panel: AskState;
  turnId: number;
  answerOf: (answer: AskAnswer) => AskAnswer;
  showTextInput: boolean;
}): AskState {
  if (!panel.thread.some(({ id }) => id === turnId)) return panel;
  return {
    ...panel,
    showTextInput,
    thread: panel.thread.map((turn) =>
      turn.id === turnId ? { ...turn, answer: answerOf(turn.answer) } : turn,
    ),
  };
}

export function panelAfter({
  panel,
  change,
}: {
  panel: AskState;
  change: PanelChange;
}): AskState {
  switch (change.kind) {
    case "asked":
      return {
        ...panel,
        showTextInput: false,
        thread: [
          ...panel.thread,
          {
            id: change.turnId,
            question: change.question,
            answer: { kind: "waiting" },
            summarizedBefore: false,
          },
        ],
      };
    case "answered":
      return withTurnAnswer({
        panel,
        turnId: change.turnId,
        answerOf: () => change.answer,
        showTextInput:
          change.answer.kind === "failed" ? true : panel.showTextInput,
      });
    case "stopped":
      return withTurnAnswer({
        panel,
        turnId: change.turnId,
        answerOf: stoppedAnswer,
        showTextInput: panel.showTextInput,
      });
    case "summarized":
      return {
        ...panel,
        thread: panel.thread.map((turn) =>
          turn.id === change.turnId
            ? { ...turn, summarizedBefore: true }
            : turn,
        ),
      };
    case "input-shown":
      return { ...panel, showTextInput: true };
    case "input-toggled":
      return { ...panel, showTextInput: !panel.showTextInput };
    case "chat":
      return { ...panel, chat: change.chat };
    case "cleared":
      return { ...emptyPanel };
    default: {
      const _exhaustive: never = change;
      return _exhaustive;
    }
  }
}

export function showsAnswer(panel: AskState): boolean {
  const answer = panel.thread.at(-1)?.answer;
  switch (answer?.kind) {
    case undefined:
      return false;
    case "waiting":
    case "streaming":
      return true;
    case "done":
    case "interrupted":
    case "failed":
      return answer.text !== "";
    default: {
      const _exhaustive: never = answer;
      return _exhaustive;
    }
  }
}
