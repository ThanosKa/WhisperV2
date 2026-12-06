import { describe, expect, test } from "vitest";
import type { AskAnswer, AskTurn, Citation } from "@/shared/ask-thread";
import {
  askHeader,
  askIndicators,
  askQuestion,
  askReducer,
  closesOnEscape,
  emptyAsk,
  hasResponse,
  interruptsOnEscape,
  isTypingDue,
  shownTurn,
  streamErrorText,
  wordsDue,
  type AskAction,
  type AskView,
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
}): AskTurn => ({ id, question, answer });

const main = ({
  thread,
  showTextInput = false,
}: {
  thread: AskTurn[];
  showTextInput?: boolean;
}): AskAction => ({
  kind: "main-state",
  state: { thread, showTextInput, useScreenCapture: true },
  plansUrl: "https://www.app-whisper.com/pricing",
});

const streaming = (
  text: string,
  more: Partial<Extract<AskAnswer, { kind: "streaming" }>> = {},
): AskAnswer => ({
  kind: "streaming",
  text,
  citations: [],
  searching: false,
  searchQueries: [],
  ...more,
});

const done = (text: string, citations: Citation[] = []): AskAnswer => ({
  kind: "done",
  text,
  citations,
});

const shown = ({ state }: { state: AskView }) =>
  state.turns.map((typed) => shownTurn({ typed }));

const shownAnswers = ({ state }: { state: AskView }) =>
  shown({ state }).flatMap(({ id, answer }) =>
    answer === null ? [] : [{ id, text: answer.text, done: answer.done }],
  );

const typeAll = (state: AskView): AskView => {
  let next = state;
  for (let ticks = 0; isTypingDue({ state: next }) && ticks < 1000; ticks++)
    next = askReducer({ state: next, action: { kind: "type-next", words: 1 } });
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
        answer: null,
        interrupted: false,
      },
    ]);
    expect(askQuestion({ state })).toBe("What is due today?");
  });

  test("main sending the same thread again adds nothing", () => {
    const thread = [turn({ answer: { kind: "waiting" } })];
    const state = run({ actions: [main({ thread }), main({ thread })] });

    expect(state.turns).toHaveLength(1);
  });
});

describe("the answer", () => {
  test("is typed out a word at a time as it streams in", () => {
    let state = run({
      actions: [
        main({ thread: [turn({ answer: streaming("The fake server") })] }),
      ],
    });
    expect(shownAnswers({ state })).toEqual([{ id: 1, text: "", done: false }]);

    state = askReducer({ state, action: { kind: "type-next", words: 1 } });
    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "The", done: false },
    ]);
    state = askReducer({ state, action: { kind: "type-next", words: 1 } });
    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "The fake", done: false },
    ]);
    state = askReducer({ state, action: { kind: "type-next", words: 1 } });
    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "The fake server", done: false },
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
      shown({ state }).map(({ question, answer }) => [question, answer?.text]),
    ).toEqual([
      ["One", "First answer"],
      ["Two", "Second answer"],
    ]);
  });

  test("a late tick types every word owed since the last, at one word per 4 ms", () => {
    const state = run({
      actions: [
        main({
          thread: [turn({ answer: streaming("One two three four five") })],
        }),
        { kind: "type-next", words: wordsDue({ elapsedMs: 13 }) },
      ],
    });

    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "One two three", done: false },
    ]);
    expect(
      [1, 3, 4, 9, 40].map((elapsedMs) => wordsDue({ elapsedMs })),
    ).toEqual([1, 1, 1, 2, 10]);
  });
});

describe("the header", () => {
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

  test("says Analyze for 800 ms after a request starts, then Thinking until the answer starts", () => {
    let state = run({
      actions: [main({ thread: [turn({ answer: { kind: "waiting" } })] })],
    });
    expect(askHeader({ state })).toEqual({
      label: "Analyze",
      icon: "brain",
      pulsing: true,
      dots: true,
    });

    state = askReducer({ state, action: { kind: "analyze-elapsed" } });
    expect(askHeader({ state })).toEqual({
      label: "Thinking",
      icon: "brain",
      pulsing: true,
      dots: true,
    });

    state = run({
      from: state,
      actions: [main({ thread: [turn({ answer: streaming("") })] })],
    });
    expect(askHeader({ state }).label).toBe("Thinking");

    state = run({
      from: state,
      actions: [main({ thread: [turn({ answer: streaming("Hi") })] })],
    });
    expect(askHeader({ state })).toEqual({
      label: "AI Response",
      icon: "sparkles",
      pulsing: false,
      dots: false,
    });
  });

  test("a new question says Analyze again", () => {
    const first = turn({ id: 1, answer: done("Hi") });
    const state = run({
      actions: [
        main({ thread: [first] }),
        { kind: "analyze-elapsed" },
        main({ thread: [first, turn({ id: 2, answer: { kind: "waiting" } })] }),
      ],
    });

    expect(askHeader({ state }).label).toBe("Analyze");
  });

  test("says Searching with the globe while the web is searched", () => {
    const state = run({
      actions: [
        main({ thread: [turn({ answer: { kind: "waiting" } })] }),
        { kind: "analyze-elapsed" },
        main({
          thread: [
            turn({
              answer: streaming("", {
                searching: true,
                searchQueries: ["weather athens"],
              }),
            }),
          ],
        }),
      ],
    });

    expect(askHeader({ state })).toEqual({
      label: "Searching",
      icon: "globe",
      pulsing: true,
      dots: true,
    });
  });
});

describe("what the thread shows while it waits", () => {
  test("one pulsing dot while main loads, three dots once it streams with no text yet, nothing once text comes", () => {
    let state = run({
      actions: [main({ thread: [turn({ answer: { kind: "waiting" } })] })],
    });
    expect(askIndicators({ state })).toEqual({
      search: null,
      waiting: "loading",
    });

    state = run({
      from: state,
      actions: [main({ thread: [turn({ answer: streaming("") })] })],
    });
    expect(askIndicators({ state })).toEqual({
      search: null,
      waiting: "streaming",
    });

    state = run({
      from: state,
      actions: [main({ thread: [turn({ answer: streaming("Hi") })] })],
    });
    expect(askIndicators({ state })).toEqual({ search: null, waiting: null });
  });

  test("the web search, with every query searched for so far", () => {
    const searching = (searchQueries: string[]) =>
      run({
        actions: [
          main({
            thread: [
              turn({
                answer: streaming("", { searching: true, searchQueries }),
              }),
            ],
          }),
        ],
      });

    expect(askIndicators({ state: searching([]) })).toEqual({
      search: { label: "Searching the web...", query: "", shiny: "label" },
      waiting: null,
    });
    expect(
      askIndicators({ state: searching(["athens weather"]) }).search,
    ).toEqual({
      label: "Searching the web for",
      query: " athens weather",
      shiny: "query",
    });
    expect(
      askIndicators({ state: searching(["athens weather", "athens rain"]) })
        .search,
    ).toEqual({
      label: "Searching the web for multiple queries",
      query: " athens weather, athens rain",
      shiny: "query",
    });
  });

  test("a search that ends with no text shows nothing still searching", () => {
    const state = run({
      actions: [
        main({
          thread: [
            turn({
              answer: streaming("", {
                searching: true,
                searchQueries: ["athens weather"],
              }),
            }),
          ],
        }),
        main({ thread: [turn({ answer: done("") })], showTextInput: true }),
      ],
    });

    expect(askIndicators({ state })).toEqual({ search: null, waiting: null });
    expect(askHeader({ state }).icon).not.toBe("globe");
  });
});

describe("Escape", () => {
  const typing = () =>
    run({
      actions: [
        main({ thread: [turn({ answer: streaming("One two three") })] }),
        { kind: "type-next", words: 1 },
      ],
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
                citations: [],
              },
            }),
          ],
          showTextInput: true,
        }),
      ],
    });

    expect(shown({ state })).toEqual([
      {
        id: 1,
        question: "Q",
        screenshot: null,
        answer: { text: "One", done: true, sources: null, links: [] },
        interrupted: true,
      },
    ]);
    expect(interruptsOnEscape({ state })).toBe(false);
    expect(state.showTextInput).toBe(true);
  });

  test("stopping an answer main has finished but the window still types also marks it Interrupted", () => {
    const state = run({
      actions: [
        main({ thread: [turn({ answer: done("One two three") })] }),
        { kind: "type-next", words: 1 },
        { kind: "interrupt-requested" },
      ],
    });

    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "One", done: true },
    ]);
    expect(shown({ state })[0]?.interrupted).toBe(true);
    expect(isTypingDue({ state })).toBe(false);
  });

  test("closes the window only when it shows no request and no answer", () => {
    expect(closesOnEscape({ state: emptyAsk })).toBe(true);
    expect(
      closesOnEscape({
        state: run({
          actions: [main({ thread: [turn({ answer: { kind: "waiting" } })] })],
        }),
      }),
    ).toBe(false);
    expect(
      closesOnEscape({
        state: typeAll(run({ actions: answered({ text: "Done" }) })),
      }),
    ).toBe(false);
  });
});

describe("closing with the close button", () => {
  test("clears the thread and shows the input again", () => {
    const state = askReducer({
      state: typeAll(run({ actions: answered({ text: "Done" }) })),
      action: { kind: "close" },
    });

    expect(state.turns).toEqual([]);
    expect(hasResponse({ state })).toBe(false);
    expect(state.showTextInput).toBe(true);
    expect(isTypingDue({ state })).toBe(false);
  });
});

describe("a failed request", () => {
  test('types "Something went wrong." as the answer, then shows the input again', () => {
    const state = typeAll(
      run({
        actions: [
          main({ thread: [turn({ answer: { kind: "waiting" } })] }),
          main({
            thread: [
              turn({
                answer: {
                  kind: "failed",
                  text: "",
                  citations: [],
                  error: "fetch failed",
                },
              }),
            ],
            showTextInput: true,
          }),
        ],
      }),
    );

    expect(shownAnswers({ state })).toEqual([
      { id: 1, text: "Something went wrong.", done: true },
    ]);
    expect(state.showTextInput).toBe(true);
    expect(interruptsOnEscape({ state })).toBe(false);
  });

  test("that breaks off mid-answer keeps the text already typed and its sources, and types the failure after it", () => {
    const partly = run({
      actions: [
        main({ thread: [turn({ answer: streaming("Hello there") })] }),
        { kind: "type-next", words: 1 },
        main({
          thread: [
            turn({
              answer: {
                kind: "failed",
                text: "Hello there",
                citations: CITES,
                error: "terminated",
              },
            }),
          ],
          showTextInput: true,
        }),
      ],
    });
    expect(shownAnswers({ state: partly })).toEqual([
      { id: 1, text: "Hello", done: false },
    ]);

    const [finished] = shown({ state: typeAll(partly) });
    expect(finished?.answer).toEqual({
      text: "Hello there\n\nSomething went wrong.",
      done: true,
      sources: CITES,
      links: CITES,
    });
  });

  test("over the daily limit, says so with a link to the pricing page and never promises unlimited", () => {
    const text =
      "**Daily limit reached**\n\nYou've used all your responses for today.\n\n[See plans](https://www.app-whisper.com/pricing) for a higher daily limit.";
    const plansUrl = "https://www.app-whisper.com/pricing";
    expect(
      streamErrorText({
        error: "LLM stream API error: 429 Daily limit reached",
        plansUrl,
      }),
    ).toBe(text);
    expect(
      streamErrorText({ error: "HTTP 429 Too Many Requests", plansUrl }),
    ).toBe(text);
    expect(streamErrorText({ error: "too many requests", plansUrl })).toBe(
      text,
    );
  });

  test("over the daily limit with no higher plan, offers no plans", () => {
    expect(
      streamErrorText({
        error: "LLM stream API error: 429 Daily limit reached",
        plansUrl: null,
      }),
    ).toBe(
      "**Daily limit reached**\n\nYou've used all your responses for today.",
    );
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
