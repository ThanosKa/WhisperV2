import { describe, expect, test } from "vitest";
import type { AskState } from "@/shared/ipc-types";
import {
  askHeader,
  askIndicators,
  askReducer,
  closesOnEscape,
  emptyAsk,
  hasResponse,
  interruptsOnEscape,
  isTypingDue,
  parseCitations,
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

const shownAnswers = ({ state }: { state: AskView }) =>
  state.thread.flatMap((item) =>
    item.kind === "answer"
      ? [{ id: item.id, text: item.text.slice(0, item.shown), done: item.done }]
      : [],
  );

const answerCitations = ({ state }: { state: AskView }) =>
  state.thread.flatMap((item) =>
    item.kind === "answer"
      ? [{ id: item.id, sources: item.sources, links: item.citationLinks }]
      : [],
  );

const mainState = (changes: Partial<AskState> = {}): AskAction => ({
  kind: "main-state",
  state: {
    isLoading: false,
    isStreaming: false,
    currentQuestion: "",
    currentResponse: "",
    showTextInput: true,
    interrupted: false,
    screenshotData: null,
    useScreenCapture: true,
    isSearching: false,
    searchCompleted: false,
    searchQuery: null,
    citations: [],
    ...changes,
  },
});

describe("a question typed in the Ask window", () => {
  test("shows at once as the user message", () => {
    const state = run({
      actions: [{ kind: "send", text: "What is due today?" }],
    });

    expect(state.thread).toEqual([
      { kind: "question", id: 1, text: "What is due today?", screenshot: null },
    ]);
  });
});

const SHOT = { base64: "iVBORw0KGgo", timestamp: 1_764_000_000_000 };

describe("the question in the thread", () => {
  test("main's copy of a typed question is not added again, and its screenshot joins it once taken", () => {
    const state = run({
      actions: [
        { kind: "send", text: "What is due today?" },
        mainState({
          isLoading: true,
          currentQuestion: "What is due today?",
          showTextInput: false,
        }),
        mainState({
          isLoading: true,
          currentQuestion: "What is due today?",
          showTextInput: false,
          screenshotData: SHOT,
        }),
      ],
    });

    expect(state.thread).toEqual([
      { kind: "question", id: 1, text: "What is due today?", screenshot: SHOT },
    ]);
  });

  test("a question main asks (an insight from Listen, the shortcut) is added from its state, with its screenshot", () => {
    const state = run({
      actions: [
        mainState({
          isLoading: true,
          currentQuestion: "Assist me",
          showTextInput: false,
        }),
        mainState({
          isLoading: true,
          currentQuestion: "Assist me",
          showTextInput: false,
          screenshotData: SHOT,
        }),
      ],
    });

    expect(state.thread).toEqual([
      { kind: "question", id: 1, text: "Assist me", screenshot: SHOT },
    ]);
  });

  test("a question keeps the first screenshot it got", () => {
    const later = { base64: "other", timestamp: SHOT.timestamp + 1 };
    const state = run({
      actions: [
        mainState({
          isLoading: true,
          currentQuestion: "Assist me",
          screenshotData: SHOT,
        }),
        mainState({
          isLoading: true,
          currentQuestion: "Assist me",
          screenshotData: later,
        }),
      ],
    });

    expect(state.thread).toEqual([
      { kind: "question", id: 1, text: "Assist me", screenshot: SHOT },
    ]);
  });

  test("main asking again while it still loads adds nothing", () => {
    const state = run({
      actions: [
        mainState({ isLoading: true, currentQuestion: "One" }),
        mainState({ isLoading: true, currentQuestion: "One" }),
      ],
    });

    expect(state.thread).toHaveLength(1);
  });
});

const streamed = ({
  question = "Q",
  chunks,
}: {
  question?: string;
  chunks: string[];
}): AskAction[] => [
  { kind: "send", text: question },
  mainState({
    isLoading: true,
    currentQuestion: question,
    showTextInput: false,
  }),
  mainState({
    isStreaming: true,
    currentQuestion: question,
    showTextInput: false,
  }),
  ...chunks.map((_, index) =>
    mainState({
      isStreaming: true,
      currentQuestion: question,
      currentResponse: chunks.slice(0, index + 1).join(""),
      showTextInput: false,
    }),
  ),
  mainState({
    currentQuestion: question,
    currentResponse: chunks.join(""),
    showTextInput: false,
  }),
];

const typeAll = (state: AskView): AskView => {
  let next = state;
  for (let ticks = 0; isTypingDue({ state: next }) && ticks < 1000; ticks++)
    next = askReducer({ state: next, action: { kind: "type-next", words: 1 } });
  return next;
};

describe("the answer", () => {
  test("is typed out a word at a time as it streams in", () => {
    let state = run({
      actions: [
        { kind: "send", text: "Q" },
        mainState({
          isStreaming: true,
          currentQuestion: "Q",
          currentResponse: "The fake server",
          showTextInput: false,
        }),
      ],
    });
    expect(shownAnswers({ state })).toEqual([{ id: 2, text: "", done: false }]);

    state = askReducer({ state, action: { kind: "type-next", words: 1 } });
    expect(shownAnswers({ state })).toEqual([
      { id: 2, text: "The", done: false },
    ]);
    state = askReducer({ state, action: { kind: "type-next", words: 1 } });
    expect(shownAnswers({ state })).toEqual([
      { id: 2, text: "The fake", done: false },
    ]);
    state = askReducer({ state, action: { kind: "type-next", words: 1 } });
    expect(shownAnswers({ state })).toEqual([
      { id: 2, text: "The fake server", done: false },
    ]);
  });

  test("waits for more while main still streams, and is done once main has finished and it is all shown", () => {
    let state = typeAll(
      run({ actions: streamed({ chunks: ["The fake server"] }).slice(0, 4) }),
    );
    expect(shownAnswers({ state })).toEqual([
      { id: 2, text: "The fake server", done: false },
    ]);
    expect(isTypingDue({ state })).toBe(false);

    state = typeAll(
      run({
        from: state,
        actions: [
          mainState({
            isStreaming: true,
            currentQuestion: "Q",
            currentResponse: "The fake server answers.",
            showTextInput: false,
          }),
          mainState({
            currentQuestion: "Q",
            currentResponse: "The fake server answers.",
            showTextInput: false,
          }),
        ],
      }),
    );
    expect(shownAnswers({ state })).toEqual([
      { id: 2, text: "The fake server answers.", done: true },
    ]);
    expect(state.thread.map((item) => item.kind)).toEqual([
      "question",
      "answer",
    ]);
  });

  test("a second question gets its own answer after the first", () => {
    const first = typeAll(
      run({ actions: streamed({ question: "One", chunks: ["First answer"] }) }),
    );
    const state = typeAll(
      run({
        from: first,
        actions: streamed({ question: "Two", chunks: ["Second answer"] }),
      }),
    );

    expect(
      state.thread.map((item) =>
        item.kind === "question" ? item.text : item.kind,
      ),
    ).toEqual(["One", "answer", "Two", "answer"]);
    expect(shownAnswers({ state }).map((answer) => answer.text)).toEqual([
      "First answer",
      "Second answer",
    ]);
  });

  test("a late tick types every word owed since the last, at one word per 4 ms", () => {
    const state = run({
      actions: [
        { kind: "send", text: "Q" },
        mainState({
          isStreaming: true,
          currentQuestion: "Q",
          currentResponse: "One two three four five",
          showTextInput: false,
        }),
        { kind: "type-next", words: wordsDue({ elapsedMs: 13 }) },
      ],
    });

    expect(shownAnswers({ state })).toEqual([
      { id: 2, text: "One two three", done: false },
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
          actions: [mainState({ isLoading: true, currentQuestion: "Q" })],
        }),
      }),
    ).toBe(true);
  });

  test("says Analyze for 800 ms after a request starts, then Thinking until the answer starts", () => {
    let state = run({
      actions: [mainState({ isLoading: true, currentQuestion: "Q" })],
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
      actions: [mainState({ isStreaming: true, currentQuestion: "Q" })],
    });
    expect(askHeader({ state })).toEqual({
      label: "Thinking",
      icon: "brain",
      pulsing: true,
      dots: true,
    });

    state = run({
      from: state,
      actions: [
        mainState({
          isStreaming: true,
          currentQuestion: "Q",
          currentResponse: "Hi",
        }),
      ],
    });
    expect(askHeader({ state })).toEqual({
      label: "AI Response",
      icon: "sparkles",
      pulsing: false,
      dots: false,
    });
  });

  test("says Searching with the globe while the web is searched", () => {
    const state = run({
      actions: [
        mainState({ isLoading: true, currentQuestion: "Q" }),
        { kind: "analyze-elapsed" },
        mainState({
          isStreaming: true,
          isSearching: true,
          searchQuery: "weather athens",
          currentQuestion: "Q",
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
      actions: [mainState({ isLoading: true, currentQuestion: "Q" })],
    });
    expect(askIndicators({ state })).toEqual({
      search: null,
      waiting: "loading",
    });

    state = run({
      from: state,
      actions: [mainState({ isStreaming: true, currentQuestion: "Q" })],
    });
    expect(askIndicators({ state })).toEqual({
      search: null,
      waiting: "streaming",
    });

    state = run({
      from: state,
      actions: [
        mainState({
          isStreaming: true,
          currentQuestion: "Q",
          currentResponse: "Hi",
        }),
      ],
    });
    expect(askIndicators({ state })).toEqual({ search: null, waiting: null });
  });

  test("the web search, with every query searched for so far", () => {
    let state = run({
      actions: [
        mainState({
          isStreaming: true,
          isSearching: true,
          currentQuestion: "Q",
        }),
      ],
    });
    expect(askIndicators({ state })).toEqual({
      search: { label: "Searching the web...", query: "", shiny: "label" },
      waiting: null,
    });

    state = run({
      from: state,
      actions: [
        mainState({
          isStreaming: true,
          isSearching: true,
          searchQuery: "athens weather",
          currentQuestion: "Q",
        }),
      ],
    });
    expect(askIndicators({ state }).search).toEqual({
      label: "Searching the web for",
      query: " athens weather",
      shiny: "query",
    });

    state = run({
      from: state,
      actions: [
        mainState({
          isStreaming: true,
          isSearching: true,
          searchQuery: "athens rain",
          currentQuestion: "Q",
        }),
      ],
    });
    expect(askIndicators({ state }).search).toEqual({
      label: "Searching the web for multiple queries",
      query: " athens weather, athens rain",
      shiny: "query",
    });
  });

  test("a new typed question forgets the queries of the last search", () => {
    const searched = run({
      actions: [
        mainState({
          isStreaming: true,
          isSearching: true,
          searchQuery: "athens weather",
          currentQuestion: "Q",
        }),
      ],
    });
    const state = run({
      from: searched,
      actions: [
        { kind: "send", text: "Next" },
        mainState({
          isStreaming: true,
          isSearching: true,
          currentQuestion: "Next",
        }),
      ],
    });

    expect(askIndicators({ state }).search).toEqual({
      label: "Searching the web...",
      query: "",
      shiny: "label",
    });
  });
});

describe("Escape", () => {
  const typing = () =>
    askReducer({
      state: run({
        actions: [
          { kind: "send", text: "Q" },
          mainState({
            isStreaming: true,
            currentQuestion: "Q",
            currentResponse: "One two three",
            showTextInput: false,
          }),
        ],
      }),
      action: { kind: "type-next", words: 1 },
    });

  test("interrupts an answer still streaming or typing: it keeps what was typed, and Interrupted shows under it once", () => {
    expect(interruptsOnEscape({ state: typing() })).toBe(true);

    let state = run({
      from: typing(),
      actions: [
        { kind: "interrupt-requested" },
        mainState({
          interrupted: true,
          currentQuestion: "Q",
          currentResponse: "One two three four",
        }),
        { kind: "stop" },
      ],
    });
    expect(shownAnswers({ state })).toEqual([
      { id: 2, text: "One", done: true },
    ]);
    expect(state.thread.map((item) => item.kind)).toEqual([
      "question",
      "answer",
      "interrupted",
    ]);
    expect(interruptsOnEscape({ state })).toBe(false);

    state = run({
      from: state,
      actions: [
        { kind: "send", text: "Again" },
        mainState({
          isStreaming: true,
          currentQuestion: "Again",
          currentResponse: "Yes no",
          showTextInput: false,
        }),
        { kind: "interrupt-requested" },
        { kind: "stop" },
      ],
    });
    expect(state.thread.map((item) => item.kind)).toEqual([
      "question",
      "answer",
      "interrupted",
      "question",
      "answer",
    ]);
  });

  test("closes the window only when it shows no request and no answer", () => {
    expect(closesOnEscape({ state: emptyAsk })).toBe(true);
    expect(
      closesOnEscape({
        state: run({
          actions: [mainState({ isLoading: true, currentQuestion: "Q" })],
        }),
      }),
    ).toBe(false);
    expect(
      closesOnEscape({
        state: typeAll(run({ actions: streamed({ chunks: ["Done"] }) })),
      }),
    ).toBe(false);
  });
});

describe("closing with the close button", () => {
  test("clears the thread and the request, and shows the input again", () => {
    const answered = typeAll(run({ actions: streamed({ chunks: ["Done"] }) }));
    const state = askReducer({ state: answered, action: { kind: "close" } });

    expect(state.thread).toEqual([]);
    expect(hasResponse({ state })).toBe(false);
    expect(state.showTextInput).toBe(true);
    expect(state.typing).toBe(false);
  });

  test("the next answer is typed into a new thread", () => {
    const closed = askReducer({
      state: typeAll(
        run({ actions: streamed({ question: "One", chunks: ["First"] }) }),
      ),
      action: { kind: "close" },
    });
    const state = typeAll(
      run({
        from: closed,
        actions: streamed({ question: "Two", chunks: ["Second"] }),
      }),
    );

    expect(shownAnswers({ state }).map((answer) => answer.text)).toEqual([
      "Second",
    ]);
  });
});

describe("a failed request", () => {
  test('shows "Something went wrong." as the answer and hides the input', () => {
    const state = typeAll(
      run({
        actions: [
          { kind: "send", text: "Q" },
          mainState({
            isLoading: true,
            currentQuestion: "Q",
            showTextInput: false,
          }),
          mainState({ currentQuestion: "Q", showTextInput: true }),
          {
            kind: "stream-error",
            text: streamErrorText({ error: "fetch failed", apiBaseUrl: "" }),
          },
        ],
      }),
    );

    expect(shownAnswers({ state })).toEqual([
      { id: 2, text: "Something went wrong.", done: false },
    ]);
    expect(state.showTextInput).toBe(false);
    expect(interruptsOnEscape({ state })).toBe(true);
  });

  test("over the daily limit, says so with a link to the pricing page", () => {
    const text =
      "**Daily limit reached**\n\nYou've used all your free responses for today.\n\n[Upgrade to Pro](https://www.app-whisper.com/pricing) for unlimited responses.";
    expect(
      streamErrorText({
        error: "quota_exceeded",
        apiBaseUrl: "https://www.app-whisper.com/",
      }),
    ).toBe(text);
    expect(
      streamErrorText({ error: "HTTP 429 Too Many Requests", apiBaseUrl: "" }),
    ).toBe(text);
    expect(
      streamErrorText({
        error: "too many requests",
        apiBaseUrl: "http://localhost:3000",
      }),
    ).toContain("(http://localhost:3000/pricing)");
  });
});

const CITES = [
  { url: "https://weather.example/athens", title: "Athens weather" },
  { url: "https://news.example/heat", title: "Heat wave" },
];

describe("a web search answer", () => {
  const searched = (): AskAction[] => [
    { kind: "send", text: "Weather?" },
    mainState({
      isLoading: true,
      currentQuestion: "Weather?",
      showTextInput: false,
    }),
    mainState({
      isStreaming: true,
      isSearching: true,
      searchQuery: "athens weather",
      currentQuestion: "Weather?",
      showTextInput: false,
    }),
    mainState({
      isStreaming: true,
      searchCompleted: true,
      citations: CITES,
      currentQuestion: "Weather?",
      showTextInput: false,
    }),
    mainState({
      isStreaming: true,
      searchCompleted: true,
      citations: CITES,
      currentQuestion: "Weather?",
      currentResponse: "Sunny [1].",
      showTextInput: false,
    }),
    mainState({
      searchCompleted: true,
      citations: CITES,
      currentQuestion: "Weather?",
      currentResponse: "Sunny [1].",
      showTextInput: false,
    }),
  ];

  test("lists its sources once main has finished, and links its [n] markers once it is typed out", () => {
    const streamedDone = run({ actions: searched() });
    expect(answerCitations({ state: streamedDone })).toEqual([
      { id: 2, sources: CITES, links: null },
    ]);

    const state = typeAll(streamedDone);
    expect(answerCitations({ state })).toEqual([
      { id: 2, sources: CITES, links: CITES },
    ]);
  });

  test("an answer with no search has neither", () => {
    const state = typeAll(
      run({ actions: streamed({ chunks: ["Plain [1]."] }) }),
    );

    expect(answerCitations({ state })).toEqual([
      { id: 2, sources: null, links: null },
    ]);
  });

  test("main's citations are read as a list of url and title; anything else is left out", () => {
    expect(parseCitations({ citations: CITES })).toEqual(CITES);
    expect(
      parseCitations({
        citations: [
          { url: "not a url", title: "x" },
          { title: "no url" },
          7,
          CITES[0],
        ],
      }),
    ).toEqual([CITES[0]]);
    expect(parseCitations({ citations: { url: "https://a.example" } })).toEqual(
      [],
    );
    expect(parseCitations({ citations: undefined })).toEqual([]);
  });
});
