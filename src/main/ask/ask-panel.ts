import type {
  AskAnswer,
  AskChat,
  AskState,
  AskTurn,
} from "@/shared/ask-thread";

export const emptyPanel: AskState = {
  thread: [],
  chat: null,
};

export type PanelChange =
  | {
      kind: "asked";
      turnId: number;
      question: string;
      insteadOf: number | null;
    }
  | { kind: "answered"; turnId: number; answer: AskAnswer }
  | { kind: "summarized"; turnId: number }
  | { kind: "chat"; chat: AskChat | null }
  | { kind: "opened"; thread: AskTurn[]; chat: AskChat }
  | { kind: "cleared" };

function turnsBefore({
  thread,
  turnId,
}: {
  thread: AskTurn[];
  turnId: number | null;
}): AskTurn[] {
  const index = thread.findIndex(({ id }) => id === turnId);
  return index === -1 ? thread : thread.slice(0, index);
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
        thread: [
          ...turnsBefore({ thread: panel.thread, turnId: change.insteadOf }),
          {
            id: change.turnId,
            question: change.question,
            answer: { kind: "waiting" },
            summarizedBefore: false,
          },
        ],
      };
    case "answered":
      if (!panel.thread.some(({ id }) => id === change.turnId)) return panel;
      return {
        ...panel,
        thread: panel.thread.map((turn) =>
          turn.id === change.turnId ? { ...turn, answer: change.answer } : turn,
        ),
      };
    case "summarized":
      return {
        ...panel,
        thread: panel.thread.map((turn) =>
          turn.id === change.turnId
            ? { ...turn, summarizedBefore: true }
            : turn,
        ),
      };
    case "chat":
      return { ...panel, chat: change.chat };
    case "opened":
      return { thread: change.thread, chat: change.chat };
    case "cleared":
      return { ...emptyPanel };
    default: {
      const _exhaustive: never = change;
      return _exhaustive;
    }
  }
}

export function isAnswering(panel: AskState): boolean {
  const kind = panel.thread.at(-1)?.answer.kind;
  return kind === "waiting" || kind === "streaming";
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
