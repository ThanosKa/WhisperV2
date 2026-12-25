import type { AskActivity, AskState, AskStep } from "@/shared/ask-thread";
import { DEMO_STEPS, PRICING_ANSWER } from "./fixtures";
import { deltasOf, LONG_ANSWER } from "./long-answer";

type Frame = {
  after: number;
  text: string;
  thinking: string;
  steps: AskStep[];
  activity: AskActivity | null;
};

const INTRO = "I'll check what you agreed first, then look it up.";
const THINKING = "They want a comparison, so I need the call and the market.";
const STEPS: AskStep[] = DEMO_STEPS.map((step) => ({
  ...step,
  at: INTRO.length,
}));

const FRAMES: Frame[] = [
  {
    after: 600,
    text: "",
    thinking: THINKING,
    steps: [],
    activity: { kind: "thinking" },
  },
  {
    after: 1200,
    text: INTRO,
    thinking: THINKING,
    steps: [],
    activity: null,
  },
  ...[
    { kind: "searching_conversations" } as const,
    { kind: "reading_conversation", title: "Weekly sync" } as const,
    { kind: "web_search" } as const,
    { kind: "web_fetch" } as const,
    { kind: "thinking" } as const,
  ].map((activity, index) => ({
    after: 1500,
    text: INTRO,
    thinking: THINKING,
    steps: STEPS.slice(0, index),
    activity,
  })),
  {
    after: 1000,
    text: INTRO + PRICING_ANSWER,
    thinking: THINKING,
    steps: STEPS,
    activity: null,
  },
];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function playLongAnswer({
  state,
  show,
}: {
  state: AskState;
  show: (state: AskState) => void;
}): Promise<void> {
  const turn = (answer: AskState["thread"][number]["answer"]) =>
    show({
      ...state,
      thread: [
        ...state.thread,
        {
          id: 901,
          question: "How should I handle the renewal?",
          summarizedBefore: false,
          answer,
        },
      ],
    });
  const content = {
    thinking: "",
    thinkingMs: null,
    citations: [],
    steps: [],
  };

  turn({ kind: "waiting" });
  await pause(700);
  let text = "";
  for (const delta of deltasOf({ text: LONG_ANSWER })) {
    await pause(delta.after);
    text += delta.text;
    turn({ kind: "streaming", text, activity: null, ...content });
  }
  turn({ kind: "done", text, ...content });
}

export async function playAnswer({
  state,
  show,
}: {
  state: AskState;
  show: (state: AskState) => void;
}): Promise<void> {
  const question = {
    id: 900,
    question: "Is our price below the market?",
    summarizedBefore: false,
  };
  const turn = (answer: AskState["thread"][number]["answer"]) =>
    show({ ...state, thread: [...state.thread, { ...question, answer }] });

  turn({ kind: "waiting" });
  for (const { after, ...content } of FRAMES) {
    await pause(after);
    turn({ kind: "streaming", thinkingMs: 1200, citations: [], ...content });
  }
  await pause(1200);
  turn({
    kind: "done",
    text: INTRO + PRICING_ANSWER,
    thinking: THINKING,
    thinkingMs: 1200,
    citations: [
      { url: "https://pricing.example.com/plans", title: "Plans and pricing" },
    ],
    steps: STEPS,
  });
}
