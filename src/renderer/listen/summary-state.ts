import type { AgentFailureCode } from "@/shared/agent-contract";
import type { EventArgs } from "@/shared/ipc-channels";
import {
  DEFAULT_ACTIONS,
  FIXED_PROMPTS,
  pillName,
  type NamedPillKind,
} from "@/shared/summary-prompts";

export type Insight = {
  summary: string[];
  actions: string[];
  followUps: string[];
  presetId: string | null;
  reply: string | null;
};

export type SummaryState = {
  latest: Insight;
  history: Insight[];
  allSummary: string[];
  allActions: string[];
  allFollowUps: string[];
  hasReceivedFirstText: boolean;
  presetId: string | null;
  awaiting: number;
  waits: number;
  failure: AgentFailureCode | null;
};

export type SummaryAction =
  | { kind: "insight"; payload: Insight }
  | { kind: "analysis-failed"; code: AgentFailureCode }
  | { kind: "history-synced"; length: number }
  | { kind: "reset" }
  | { kind: "await-placeholder" }
  | { kind: "placeholder-elapsed" };

export const PLACEHOLDER_DELAY_MS = 2000;

const FIXED_ACTIONS = new Set<string>([
  FIXED_PROMPTS.sayNext,
  FIXED_PROMPTS.suggestFollowUps,
  FIXED_PROMPTS.recap,
]);

const emptyInsight: Insight = {
  summary: [],
  actions: [],
  followUps: [],
  presetId: null,
  reply: null,
};

export const emptySummary: SummaryState = {
  latest: emptyInsight,
  history: [],
  allSummary: [],
  allActions: [],
  allFollowUps: [],
  hasReceivedFirstText: false,
  presetId: null,
  awaiting: 0,
  waits: 0,
  failure: null,
};

const strings = ({ value }: { value: unknown }): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

const sentence = ({ value }: { value: unknown }): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

export function insightOf({
  payload,
}: {
  payload: EventArgs["listen:insights"][0];
}): Insight {
  return {
    summary: strings({ value: payload["summary"] }),
    actions: strings({ value: payload["actions"] }),
    followUps: strings({ value: payload["followUps"] }),
    presetId: payload.presetId,
    reply: sentence({ value: payload["reply"] }),
  };
}

function flatten({
  history,
  hasReceivedFirstText,
}: {
  history: Insight[];
  hasReceivedFirstText: boolean;
}) {
  const summary = new Set(history.flatMap((insight) => insight.summary));
  const actions = new Set(history.flatMap((insight) => insight.actions));
  const followUps = new Set(history.flatMap((insight) => insight.followUps));
  if (hasReceivedFirstText)
    DEFAULT_ACTIONS.forEach((action) => actions.add(action));
  return {
    allSummary: [...summary].reverse(),
    allActions: [...actions].reverse(),
    allFollowUps: [...followUps].reverse(),
  };
}

export function summaryReducer({
  state,
  action,
}: {
  state: SummaryState;
  action: SummaryAction;
}): SummaryState {
  switch (action.kind) {
    case "insight": {
      const history = [...state.history, action.payload];
      return {
        ...state,
        history,
        latest: action.payload,
        hasReceivedFirstText: true,
        presetId: action.payload.presetId,
        awaiting: 0,
        failure: null,
        ...flatten({ history, hasReceivedFirstText: true }),
      };
    }
    case "analysis-failed":
      return { ...state, failure: action.code };
    case "history-synced": {
      if (action.length === 0) return state;
      const missing = DEFAULT_ACTIONS.filter(
        (fixed) => !state.allActions.includes(fixed),
      );
      return {
        ...state,
        hasReceivedFirstText: true,
        awaiting: 0,
        allActions: [...state.allActions, ...missing],
      };
    }
    case "reset":
      return { ...emptySummary, presetId: state.presetId, waits: state.waits };
    case "await-placeholder": {
      if (state.hasReceivedFirstText || state.awaiting !== 0) return state;
      return { ...state, waits: state.waits + 1, awaiting: state.waits + 1 };
    }
    case "placeholder-elapsed": {
      if (state.hasReceivedFirstText) return { ...state, awaiting: 0 };
      return {
        ...state,
        awaiting: 0,
        hasReceivedFirstText: true,
        ...flatten({ history: state.history, hasReceivedFirstText: true }),
      };
    }
  }
}

export function hasAnyContent({ state }: { state: SummaryState }): boolean {
  return (
    state.allSummary.length > 0 ||
    state.allActions.length > 0 ||
    state.latest.actions.length > 0 ||
    state.latest.reply !== null
  );
}

export function actionLists({ state }: { state: SummaryState }): {
  fixed: string[];
  scrollable: string[];
} {
  const isFixed = (action: string) => FIXED_ACTIONS.has(action);
  return {
    fixed: state.allActions.filter(isFixed),
    scrollable: state.allActions.filter((action) => !isFixed(action)),
  };
}

const PRESET_TITLES: Record<string, string> = {
  sales: "Sales Insights",
  recruiting: "Recruiting Insights",
  "customer-support": "Support Insights",
  school: "Educational Insights",
};

const GUESSED_TITLES: [title: string, pills: NamedPillKind[]][] = [
  ["Sales Insights", ["objection", "salesFollowUp", "define"]],
  ["Recruiting Insights", ["gap", "suggestedQuestion"]],
  ["Support Insights", ["rootCause", "troubleshooting"]],
  ["Educational Insights", ["clarify", "studyQuestion"]],
];

export function insightsTitle({
  allSummary,
  allActions,
  presetId,
}: {
  allSummary: string[];
  allActions: string[];
  presetId: string | null;
}): string {
  if (allSummary.length > 0)
    return PRESET_TITLES[presetId ?? ""] ?? "Meeting Introduction";
  const mentions = (kind: NamedPillKind) =>
    allActions.some((action) => action.includes(pillName({ kind })));
  const guessed = GUESSED_TITLES.find(([, pills]) => pills.some(mentions));
  if (guessed) return guessed[0];
  return "Summary Insights";
}

export function summaryText({ latest }: { latest: Insight }): string {
  const sections: string[] = [];
  if (latest.summary.length > 0)
    sections.push(
      `Current Summary:\n${latest.summary.map((line) => `• ${line}`).join("\n")}`,
    );
  if (latest.actions.length > 0)
    sections.push(
      `\nActions:\n${latest.actions.map((line) => `▸ ${line}`).join("\n")}`,
    );
  if (latest.followUps.length > 0)
    sections.push(
      `\nFollow-Ups:\n${latest.followUps.map((line) => `▸ ${line}`).join("\n")}`,
    );
  return sections.join("\n\n").trim();
}
