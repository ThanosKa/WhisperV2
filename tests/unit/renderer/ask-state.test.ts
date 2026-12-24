import { describe, expect, test } from "vitest";
import type { AgentFailureCode } from "@/shared/agent-contract";
import {
  AskChatIdSchema,
  type AskActivity,
  type AskAnswer,
  type AskChat,
  type AskStep,
  type AskTurn,
  type Citation,
} from "@/shared/ask-thread";
import {
  askReducer,
  askStatus,
  charsDue,
  contextShown,
  emptyAsk,
  hasResponse,
  interruptsOnEscape,
  isTypingDue,
  shownTurn,
  statusLine,
  type AskAction,
  type AskView,
  type ShownAnswer,
} from "@/renderer/ask/ask-state";

const run = ({
  actions,
  from = emptyAsk,
}: {
  actions: AskAction[];
  from?: AskView;
}): AskView =>
  actions.reduce((state, action) => askReducer({ state, action }), from);

const SHOT = { base64: "iVBORw0KGgo", timestamp: 1_764_000_000_000 };

const turn = ({
  id = 1,
  question = "Q",
  answer,
}: {
  id?: number;
  question?: string;
  answer: AskAnswer;
}): AskTurn => ({ id, question, answer, summarizedBefore: false });

const main = ({
  thread,
  chat = null,
}: {
  thread: AskTurn[];
  chat?: AskChat | null;
}): AskAction => ({
  kind: "main-state",
  state: { thread, chat },
});

const streaming = (
  text: string,
  more: Partial<Extract<AskAnswer, { kind: "streaming" }>> = {},
): AskAnswer => ({
  kind: "streaming",
  text,
  thinking: "",
  thinkingMs: null,
  citations: [],
  steps: [],
  activity: null,
  ...more,
});

const done = (
  text: string,
  citations: Citation[] = [],
  steps: AskStep[] = [],
): AskAnswer => ({
  kind: "done",
  text,
  thinking: "",
  thinkingMs: null,
  citations,
  steps,
});

const shown = ({ state }: { state: AskView }) =>
  state.turns.map((typed) => shownTurn({ typed }));

const textOf = (answer: ShownAnswer): string =>
  answer.parts.map((part) => (part.kind === "text" ? part.text : "")).join("");

const shownAnswers = ({ state }: { state: AskView }) =>
  shown({ state }).flatMap(({ id, answer }) =>
    answer === null ? [] : [{ id, text: textOf(answer), done: answer.done }],
  );

const FIRST_WORD: AskAction = { kind: "type-next", elapsedMs: 70 };
const FIRST_WORD_OF_FINISHED: AskAction = { kind: "type-next", elapsedMs: 35 };

const typeAll = (state: AskView): AskView => {
  let next = state;
  for (let ticks = 0; isTypingDue({ state: next }) && ticks < 1000; ticks++)
    next = askReducer({
      state: next,
      action: { kind: "type-next", elapsedMs: 16 },
    });
  return next;
};

const answered = ({
  id = 1,
  question = "Q",
  text,
}: {
  id?: number;
  question?: string;
  text: string;
}): AskAction[] => [
  main({ thread: [turn({ id, question, answer: { kind: "waiting" } })] }),
  main({ thread: [turn({ id, question, answer: streaming(text) })] }),
  main({ thread: [turn({ id, question, answer: done(text) })] }),
];

describe("the question in the thread", () => {
  test("shows main's question, and keeps its screenshot from the one time main sends it", () => {
    const question = "What is due today?";
    const state = run({
      actions: [
        main({ thread: [turn({ question, answer: { kind: "waiting" } })] }),
        { kind: "screenshot", turnId: 1, screenshot: SHOT },
        main({ thread: [turn({ question, answer: streaming("") })] }),
      ],
    });

    expect(shown({ state })).toEqual([
      {
        id: 1,
        question: "What is due today?",
        screenshot: SHOT,
        thinking: null,
        answer: null,
        interrupted: false,
        failure: null,
      },
    ]);
  });

  test("main sending the same thread again adds nothing", () => {
    const thread = [turn({ answer: { kind: "waiting" } })];
    const state = run({ actions: [main({ thread }), main({ thread })] });

    expect(state.turns).toHaveLength(1);
  });
});

describe("the answer", () => {
  test("is typed out in whole words as it streams in", () => {
    const text = "The fake server answers with words";
    let state = run({
      actions: [main({ thread: [turn({ answer: streaming(text) })] })],
    });
    expect(shownAnswers({ state })).toEqual([{ id: 1, text: "", done: false }]);

    const steps = new Set<string>();
    while (isTypingDue({ state })) {
      state = askReducer({
        state,
        action: { kind: "type-next", elapsedMs: 16 },
      });
      steps.add(shownAnswers({ state })[0]?.text ?? "");
    }
    expect([...steps].filter((step) => step !== "")).toEqual([
      "The",
      "The fake",
      "The fake server",
      "The fake server answers",
      "The fake server answers with",
      text,
    ]);
  });

  test("waits for more while main still streams, and is done once main has finished and it is all shown", () => {
    let state = typeAll(
      run({
        actions: [
          main({ thread: [turn({ answer: streaming("The fake server") })] }),
        ],
      }),
    );
    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "The fake server", done: false },
    ]);
    expect(isTypingDue({ state })).toBe(false);

    state = run({
      from: state,
      actions: [
        main({
          thread: [turn({ answer: streaming("The fake server answers.") })],
        }),
        main({ thread: [turn({ answer: done("The fake server answers.") })] }),
      ],
    });
    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "The fake server", done: false },
    ]);

    state = typeAll(state);
    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "The fake server answers.", done: true },
    ]);
  });

  test("a second question gets its own answer after the first", () => {
    const first = turn({
      id: 1,
      question: "One",
      answer: done("First answer"),
    });
    const state = typeAll(
      run({
        actions: [
          main({ thread: [first] }),
          main({
            thread: [
              first,
              turn({ id: 2, question: "Two", answer: done("Second answer") }),
            ],
          }),
        ],
      }),
    );

    expect(
      shown({ state }).map(({ question, answer }) => [
        question,
        answer && textOf(answer),
      ]),
    ).toEqual([
      ["One", "First answer"],
      ["Two", "Second answer"],
    ]);
  });

  test("a burst from the network is spread over the frames after it, not shown at once", () => {
    const burst = "word ".repeat(20).trim();
    let state = run({
      actions: [main({ thread: [turn({ answer: streaming(burst) })] })],
    });
    const lengths = [0];
    for (let frame = 0; frame < 12; frame++) {
      state = askReducer({
        state,
        action: { kind: "type-next", elapsedMs: 16 },
      });
      lengths.push(shownAnswers({ state })[0]?.text.length ?? 0);
    }
    const added = lengths.slice(1).map((now, at) => now - (lengths[at] ?? 0));

    expect(Math.max(...added)).toBeLessThanOrEqual(10);
    expect(lengths.at(-1)).toBeGreaterThan(burst.length / 2);
  });

  test("a late frame catches up with what the time since the last one was worth", () => {
    const text = "word ".repeat(200).trim();
    const shownAfter = (frames: number[]) =>
      shownAnswers({
        state: run({
          actions: [
            main({ thread: [turn({ answer: streaming(text) })] }),
            ...frames.map((elapsedMs): AskAction => ({
              kind: "type-next",
              elapsedMs,
            })),
          ],
        }),
      })[0]?.text.length ?? 0;

    const onTime = shownAfter(Array.from({ length: 10 }, () => 16));
    expect(Math.abs(shownAfter([160]) - onTime)).toBeLessThanOrEqual(10);
  });

  test("the last words of a finished answer come sooner than while it streams", () => {
    const text = "word ".repeat(16).trim();
    const framesToEnd = (answer: AskAnswer) => {
      let state = run({
        actions: [
          main({ thread: [turn({ answer: streaming("") })] }),
          main({ thread: [turn({ answer })] }),
        ],
      });
      let frames = 0;
      while (isTypingDue({ state })) {
        state = askReducer({
          state,
          action: { kind: "type-next", elapsedMs: 16 },
        });
        frames++;
      }
      return frames;
    };

    expect(framesToEnd(done(text))).toBeLessThan(framesToEnd(streaming(text)));
    expect(framesToEnd(done(text)) * 16).toBeLessThan(400);
  });

  test("the pace follows how much waits, and never drops under its slowest", () => {
    const pace = { catchUpMs: 200, slowestPerMs: 0.1 };
    const due = (waiting: number) => charsDue({ waiting, elapsedMs: 20, pace });

    expect(due(1000)).toBeGreaterThan(due(100));
    expect(due(1)).toBe(2);
  });
});

describe("the model's thinking", () => {
  const thinkingOf = (actions: AskAction[]) =>
    shown({ state: run({ actions }) })[0]?.thinking;
  const THOUGHT = "Checking the call.\n\nThe date holds.";

  test("shows nothing while main loads or when the model sent no thinking text", () => {
    expect(
      thinkingOf([main({ thread: [turn({ answer: { kind: "waiting" } })] })]),
    ).toBeNull();
    expect(
      thinkingOf([main({ thread: [turn({ answer: streaming("") })] })]),
    ).toBeNull();
    expect(
      thinkingOf([main({ thread: [turn({ answer: done("Yes.") })] })]),
    ).toBeNull();
  });

  test("shows live while the answer has no text, then settles once text starts", () => {
    expect(
      thinkingOf([
        main({
          thread: [turn({ answer: streaming("", { thinking: THOUGHT }) })],
        }),
      ]),
    ).toEqual({ text: THOUGHT, live: true, durationMs: null });
    expect(
      thinkingOf([
        main({
          thread: [turn({ answer: streaming("Ma", { thinking: THOUGHT }) })],
        }),
      ]),
    ).toEqual({ text: THOUGHT, live: false, durationMs: null });
  });

  test("carries how long the model thought to the folded row", () => {
    expect(
      thinkingOf([
        main({
          thread: [
            turn({
              answer: streaming("Ma", {
                thinking: THOUGHT,
                thinkingMs: 12_000,
              }),
            }),
          ],
        }),
      ]),
    ).toEqual({ text: THOUGHT, live: false, durationMs: 12_000 });
  });

  test("stays, settled, on a finished, interrupted or failed answer", () => {
    const ended: AskAnswer[] = [
      {
        kind: "done",
        text: "March 1.",
        thinking: THOUGHT,
        thinkingMs: 4_000,
        citations: [],
        steps: [],
      },
      {
        kind: "interrupted",
        text: "",
        thinking: THOUGHT,
        thinkingMs: 4_000,
        citations: [],
        steps: [],
      },
      {
        kind: "failed",
        text: "",
        thinking: THOUGHT,
        thinkingMs: 4_000,
        citations: [],
        steps: [],
        code: "network",
        error: "network",
      },
    ];

    for (const answer of ended)
      expect(thinkingOf([main({ thread: [turn({ answer })] })])).toEqual({
        text: THOUGHT,
        live: false,
        durationMs: 4_000,
      });
  });
});

describe("thinking that is only blank lines", () => {
  test("shows no Thought for to open, and the status line stays", () => {
    const nothing = { text: "", thinking: "\n\n\n", thinkingMs: null };
    const live = run({
      actions: [
        main({
          thread: [
            turn({
              answer: {
                kind: "streaming",
                ...nothing,
                citations: [],
                steps: [],
                activity: null,
              },
            }),
          ],
        }),
      ],
    });

    expect(shown({ state: live })[0]?.thinking).toBeNull();
    expect(askStatus({ state: live })).toBe("Thinking…");
    expect(
      shown({
        state: run({
          actions: [
            main({
              thread: [
                turn({
                  answer: {
                    kind: "done",
                    ...nothing,
                    citations: [],
                    steps: [],
                  },
                }),
              ],
            }),
          ],
        }),
      })[0]?.thinking,
    ).toBeNull();
  });
});

describe("the thread", () => {
  test("is hidden until there is something to answer", () => {
    expect(hasResponse({ state: emptyAsk })).toBe(false);
    expect(
      hasResponse({
        state: run({
          actions: [main({ thread: [turn({ answer: { kind: "waiting" } })] })],
        }),
      }),
    ).toBe(true);
  });

  test("still shows a question that was stopped before any answer", () => {
    const state = run({
      actions: [
        main({
          thread: [
            turn({
              answer: {
                kind: "interrupted",
                text: "",
                thinking: "",
                thinkingMs: null,
                citations: [],
                steps: [],
              },
            }),
          ],
        }),
      ],
    });

    expect(hasResponse({ state })).toBe(true);
    expect(shown({ state })[0]).toMatchObject({
      question: "Q",
      interrupted: true,
    });
  });
});

describe("a chat opened from the list", () => {
  test("shows its finished answers whole, and types only what is asked next", () => {
    const opened = run({
      actions: [
        main({
          thread: [
            turn({ id: 4, answer: done("One two three") }),
            turn({ id: 5, answer: done("Four five") }),
          ],
        }),
      ],
    });

    expect(isTypingDue({ state: opened })).toBe(false);
    expect(shownAnswers({ state: opened })).toEqual([
      { id: 4, text: "One two three", done: true },
      { id: 5, text: "Four five", done: true },
    ]);

    const asked = run({
      from: opened,
      actions: [
        main({
          thread: [
            turn({ id: 4, answer: done("One two three") }),
            turn({ id: 5, answer: done("Four five") }),
            turn({ id: 6, answer: { kind: "waiting" } }),
          ],
        }),
        main({
          thread: [
            turn({ id: 4, answer: done("One two three") }),
            turn({ id: 5, answer: done("Four five") }),
            turn({ id: 6, answer: streaming("Six seven") }),
          ],
        }),
      ],
    });

    expect(isTypingDue({ state: asked })).toBe(true);
    expect(shownAnswers({ state: typeAll(asked) }).at(-1)).toMatchObject({
      id: 6,
      text: "Six seven",
    });
  });
});

describe("the status line while an answer is on its way", () => {
  const statusOf = (answer: AskAnswer) =>
    askStatus({
      state: run({ actions: [main({ thread: [turn({ answer })] })] }),
    });

  test("says Thinking while main loads and while it streams with no text yet", () => {
    expect(statusOf({ kind: "waiting" })).toBe("Thinking…");
    expect(statusOf(streaming(""))).toBe("Thinking…");
  });

  test("names what the agent is doing, one line per activity", () => {
    const says = (activity: AskActivity) =>
      statusOf(streaming("", { activity }));

    expect(says({ kind: "thinking" })).toBe("Thinking…");
    expect(says({ kind: "web_search" })).toBe("Searching the web…");
    expect(says({ kind: "web_fetch" })).toBe("Reading a page…");
    expect(says({ kind: "searching_conversations" })).toBe(
      "Searching your conversations…",
    );
    expect(says({ kind: "reading_conversation", title: "Weekly sync" })).toBe(
      "Reading Weekly sync…",
    );
  });

  test("keeps naming a tool the agent runs after text has started", () => {
    expect(
      statusOf(
        streaming("Let me check.", { activity: { kind: "web_search" } }),
      ),
    ).toBe("Searching the web…");
  });

  test("leaves Thinking to the thinking row while its text shows, but still names a tool", () => {
    const thinking = "Checking the call.";

    expect(
      statusOf(streaming("", { thinking, activity: { kind: "thinking" } })),
    ).toBeNull();
    expect(
      statusOf(streaming("", { thinking, activity: { kind: "web_search" } })),
    ).toBe("Searching the web…");
    expect(
      statusOf(streaming("Yes.", { thinking, activity: { kind: "thinking" } })),
    ).toBe("Thinking…");
  });

  test("goes away once text streams with no activity, and once the answer ends", () => {
    expect(statusOf(streaming("Hi"))).toBeNull();
    expect(statusOf(done(""))).toBeNull();
    expect(askStatus({ state: emptyAsk })).toBeNull();
  });
});

describe("the steps the model took", () => {
  const SEARCH: AskStep = {
    kind: "web_search",
    query: "Athens weather",
    at: 13,
    failed: false,
  };
  const FETCH: AskStep = {
    kind: "web_fetch",
    url: "https://example.com/athens",
    at: 13,
    failed: true,
  };
  const typedOut = (answer: AskAnswer): AskView =>
    typeAll(
      run({
        actions: [
          main({ thread: [turn({ answer: { kind: "waiting" } })] }),
          main({ thread: [turn({ answer })] }),
        ],
      }),
    );
  const partsOf = (state: AskView) => shown({ state })[0]?.answer?.parts;

  test("sit where they happened, between the text before and after them", () => {
    const text = "Let me check.\n\nIt is sunny.";

    expect(partsOf(typedOut(done(text, [], [SEARCH, FETCH])))).toEqual([
      { kind: "text", at: 0, text: "Let me check." },
      { kind: "steps", at: 13, steps: [SEARCH, FETCH], live: null },
      { kind: "text", at: 13, text: "\n\nIt is sunny." },
    ]);
  });

  test("wait for the text before them to be typed out", () => {
    const state = run({
      actions: [
        main({ thread: [turn({ answer: { kind: "waiting" } })] }),
        main({
          thread: [
            turn({ answer: streaming("Let me check.", { steps: [SEARCH] }) }),
          ],
        }),
        FIRST_WORD,
      ],
    });

    expect(partsOf(state)).toEqual([{ kind: "text", at: 0, text: "Let" }]);
  });

  test("show the running tool in the row its step will join, before any text", () => {
    const activity: AskActivity = { kind: "web_search" };
    const state = typedOut(streaming("", { activity }));

    expect(partsOf(state)).toEqual([
      { kind: "steps", at: 0, steps: [], live: activity },
    ]);
    expect(shown({ state })[0]?.answer?.typing).toBe(false);
    expect(statusLine({ state })).toBeNull();
    expect(askStatus({ state })).toBe("Searching the web…");
  });

  test("say Thinking in their own row until text follows them", () => {
    const step = { ...SEARCH, at: 0 };
    const thinking = typedOut(
      streaming("", { steps: [step], activity: { kind: "thinking" } }),
    );
    const answering = typedOut(streaming("Sunny.", { steps: [step] }));

    expect(partsOf(thinking)).toEqual([
      { kind: "steps", at: 0, steps: [step], live: { kind: "thinking" } },
    ]);
    expect(statusLine({ state: thinking })).toBeNull();
    expect(partsOf(answering)?.[0]).toMatchObject({ live: null });
  });

  test("end the live thinking row once the model turns to a tool", () => {
    const state = typedOut(
      streaming("", {
        thinking: "I should look this up.",
        activity: { kind: "web_search" },
      }),
    );

    expect(shown({ state })[0]?.thinking?.live).toBe(false);
  });

  test("stay in a finished answer that has no text, with nothing running", () => {
    const step = { ...SEARCH, at: 0 };

    expect(partsOf(typedOut(done("", [], [step])))).toEqual([
      { kind: "steps", at: 0, steps: [step], live: null },
    ]);
  });
});

describe("Escape", () => {
  const typing = () =>
    run({
      actions: [
        main({ thread: [turn({ answer: streaming("One two three") })] }),
        FIRST_WORD,
      ],
    });

  test("can be stopped from the moment the question is sent", () => {
    const state = run({
      actions: [main({ thread: [turn({ answer: { kind: "waiting" } })] })],
    });
    expect(interruptsOnEscape({ state })).toBe(true);
  });

  test("interrupts an answer still streaming or typing: it keeps what was typed, and Interrupted shows under it once", () => {
    expect(interruptsOnEscape({ state: typing() })).toBe(true);

    const state = run({
      from: typing(),
      actions: [
        { kind: "interrupt-requested" },
        main({
          thread: [
            turn({
              answer: {
                kind: "interrupted",
                text: "One two three four",
                thinking: "",
                thinkingMs: null,
                citations: [],
                steps: [],
              },
            }),
          ],
        }),
      ],
    });

    expect(shown({ state })).toEqual([
      {
        id: 1,
        question: "Q",
        screenshot: null,
        thinking: null,
        answer: {
          parts: [{ kind: "text", at: 0, text: "One" }],
          typing: false,
          done: true,
          sources: null,
          links: [],
        },
        interrupted: true,
        failure: null,
      },
    ]);
    expect(interruptsOnEscape({ state })).toBe(false);
  });

  test("stopping an answer main has finished but the window still types also marks it Interrupted", () => {
    const state = run({
      actions: [
        main({ thread: [turn({ answer: { kind: "waiting" } })] }),
        main({ thread: [turn({ answer: done("One two three") })] }),
        FIRST_WORD_OF_FINISHED,
        { kind: "interrupt-requested" },
      ],
    });

    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "One", done: true },
    ]);
    expect(shown({ state })[0]?.interrupted).toBe(true);
    expect(isTypingDue({ state })).toBe(false);
  });
});

describe("a failed request", () => {
  const failed = ({
    text = "",
    citations = [],
    code,
  }: {
    text?: string;
    citations?: Citation[];
    code: AgentFailureCode;
  }): AskAnswer => ({
    kind: "failed",
    text,
    thinking: "",
    thinkingMs: null,
    citations,
    steps: [],
    code,
    error: code,
  });

  test("shows no answer text, and names the failure by its code", () => {
    const state = typeAll(
      run({
        actions: [
          main({ thread: [turn({ answer: { kind: "waiting" } })] }),
          main({
            thread: [turn({ answer: failed({ code: "out_of_credits" }) })],
          }),
        ],
      }),
    );

    const [only] = shown({ state });
    expect(only?.answer).toBeNull();
    expect(only?.failure).toBe("out_of_credits");
    expect(interruptsOnEscape({ state })).toBe(false);
    expect(askStatus({ state })).toBeNull();
  });

  test("that breaks off mid-answer keeps the text already typed and its sources, and names the failure once it is typed out", () => {
    const partly = run({
      actions: [
        main({ thread: [turn({ answer: streaming("Hello there") })] }),
        FIRST_WORD,
        main({
          thread: [
            turn({
              answer: failed({
                text: "Hello there",
                citations: CITES,
                code: "network",
              }),
            }),
          ],
        }),
      ],
    });
    const [typing] = shown({ state: partly });
    expect(typing?.answer).toMatchObject({
      parts: [{ kind: "text", text: "Hello" }],
      done: false,
    });
    expect(typing?.failure).toBeNull();

    const [finished] = shown({ state: typeAll(partly) });
    expect(finished?.answer).toEqual({
      parts: [{ kind: "text", at: 0, text: "Hello there" }],
      typing: false,
      done: true,
      sources: CITES,
      links: CITES,
    });
    expect(finished?.failure).toBe("network");
  });
});

const ATHENS = {
  url: "https://weather.example/athens",
  title: "Athens weather",
};
const HEAT = { url: "https://news.example/heat", title: "Heat wave" };
const CITES = [ATHENS, HEAT];

describe("a web search answer", () => {
  const citations = ({ state }: { state: AskView }) =>
    shown({ state }).map(({ id, answer }) => ({
      id,
      sources: answer?.sources ?? null,
      links: answer?.links ?? [],
    }));

  test("lists its sources once main has finished, and links its [n] markers once it is typed out", () => {
    const streamed = run({
      actions: [
        main({
          thread: [
            turn({ answer: streaming("Sunny [1].", { citations: CITES }) }),
          ],
        }),
      ],
    });
    expect(citations({ state: typeAll(streamed) })).toEqual([
      { id: 1, sources: null, links: [] },
    ]);

    const finished = run({
      from: streamed,
      actions: [
        main({ thread: [turn({ answer: done("Sunny [1].", CITES) })] }),
      ],
    });
    expect(citations({ state: finished })).toEqual([
      { id: 1, sources: CITES, links: [] },
    ]);
    expect(citations({ state: typeAll(finished) })).toEqual([
      { id: 1, sources: CITES, links: CITES },
    ]);
  });

  test("an answer with no search has neither", () => {
    const state = typeAll(run({ actions: answered({ text: "Plain [1]." }) }));

    expect(citations({ state })).toEqual([{ id: 1, sources: null, links: [] }]);
  });

  test("each answer lists and links only its own sources", () => {
    const state = typeAll(
      run({
        actions: [
          main({
            thread: [
              turn({ id: 1, answer: done("Sunny [1].", [ATHENS]) }),
              turn({ id: 2, answer: done("Hot [1].", [HEAT]) }),
            ],
          }),
        ],
      }),
    );

    expect(citations({ state })).toEqual([
      { id: 1, sources: [ATHENS], links: [ATHENS] },
      { id: 2, sources: [HEAT], links: [HEAT] },
    ]);
  });
});

describe("the Context ring", () => {
  const LIMIT = 150_000;
  const shown = (contextUsed: number) =>
    contextShown({
      chat: {
        id: AskChatIdSchema.parse("chat-1"),
        ai: { model: "claude-opus-5-6", effort: "high" },
        context: { tokens: Math.round(contextUsed * LIMIT), limit: LIMIT },
      },
    });

  test("says how full the chat is, in tokens of the limit", () => {
    expect(shown(0.629)).toEqual({
      percent: 62,
      label: "Chat memory 62% full",
      text: "94K of 150K tokens used. When it fills up, earlier messages are summarized.",
      nearFull: false,
    });
  });

  test("a chat past the limit shows the limit, not more", () => {
    expect(shown(1.3).text).toContain("150K of 150K tokens used");
  });

  test.each([
    { contextUsed: 0.79, nearFull: false },
    { contextUsed: 0.8, nearFull: true },
    { contextUsed: 1.3, nearFull: true },
  ])(
    "at $contextUsed of the limit it is near full: $nearFull",
    ({ contextUsed, nearFull }) => {
      expect(shown(contextUsed).nearFull).toBe(nearFull);
    },
  );

  test("a chat past the limit, which the next question compacts, shows 100%", () => {
    expect(shown(1.3).percent).toBe(100);
  });

  test("a share that is a whole percent shows that percent, not one less", () => {
    expect(shown(85_500 / 150_000).percent).toBe(57);
  });

  test("shows the chat main sends, and none after a new chat", () => {
    const chat: AskChat = {
      id: AskChatIdSchema.parse("chat-1"),
      ai: { model: "claude-opus-5-6", effort: "high" },
      context: { tokens: 60_000, limit: 150_000 },
    };
    const open = run({ actions: [main({ thread: [], chat })] });

    expect(open.chat).toEqual(chat);
    expect(
      run({ from: open, actions: [main({ thread: [] })] }).chat,
    ).toBeNull();
  });
});
