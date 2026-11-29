import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { token } from "@/tests/support/fake-llm";
import { closeAskSetup, createAskSetup } from "./ask-setup";

// Ask's web search: what it asks the server for, and how the server's search events reach the Ask
// window (see askSetup for what is real and what stands in).

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
});

afterEach(() => closeAskSetup());

const searching = (query?: unknown) =>
  JSON.stringify(
    query === undefined
      ? { status: "searching" }
      : { status: "searching", query },
  );
const citations = (sources: { url: string; title: string }[]) =>
  JSON.stringify({ citations: sources });

const askWithSearch = ({
  userPrompt,
  webSearchEnabled = true,
}: {
  userPrompt: string;
  webSearchEnabled?: boolean;
}) =>
  ask.askService.sendMessageManual({
    userPrompt,
    useScreenCapture: false,
    webSearchEnabled,
  });

const firstPayload = () => {
  const [payload] = ask.llm.payloads;
  if (!payload) throw new Error("nothing was sent to the llm");
  return payload;
};

describe("what Ask asks the server for", () => {
  test("a search when web search is on in the Ask window", async () => {
    await askWithSearch({ userPrompt: "What is Apple stock price?" });

    expect(firstPayload()).toMatchObject({
      forceSearch: true,
      userContent: "What is Apple stock price?",
    });
  });

  test("no search when it is off", async () => {
    await askWithSearch({
      userPrompt: "What is the weather?",
      webSearchEnabled: false,
    });

    expect(firstPayload()).not.toHaveProperty("forceSearch");
  });

  test("a search for a suggested search from the summary, asking its query", async () => {
    ask.listen.presetId = "sales";

    await ask.askService.sendMessage({
      userPrompt:
        "🌐 Search: Latest Stock Price | AAPL stock price December 2025",
    });

    expect(firstPayload()).toMatchObject({
      profile: "sales_search",
      forceSearch: true,
      userContent: "AAPL stock price December 2025",
    });
  });

  test("a suggested search without a query asks its label", async () => {
    await ask.askService.sendMessage({
      userPrompt: "🌐 Search: Latest Stock Price",
    });

    expect(firstPayload()).toMatchObject({
      profile: "meeting_search",
      forceSearch: true,
      userContent: "Latest Stock Price",
    });
  });
});

describe("the search events the Ask window is sent", () => {
  test('"searching" shows the search, with its query once the server names it', async () => {
    ask.llm.answer({
      events: [searching(), searching("Apple stock"), "[DONE]"],
    });

    await askWithSearch({ userPrompt: "Test search" });

    const states = ask.states();
    expect(states).toContainEqual(
      expect.objectContaining({
        isSearching: true,
        searchCompleted: false,
        searchQuery: null,
      }),
    );
    expect(states).toContainEqual(
      expect.objectContaining({
        isSearching: true,
        searchQuery: "Apple stock",
      }),
    );
    expect(ask.lastState()).toMatchObject({
      isSearching: true,
      searchQuery: "Apple stock",
      isStreaming: false,
    });
  });

  test("the first piece of the answer ends the search", async () => {
    ask.llm.answer({
      events: [
        searching("Apple stock"),
        token("Apple"),
        token(" stock"),
        "[DONE]",
      ],
    });

    await askWithSearch({ userPrompt: "Test search" });

    expect(ask.states()).toContainEqual(
      expect.objectContaining({
        isSearching: false,
        searchCompleted: true,
        currentResponse: "Apple",
      }),
    );
    expect(ask.lastState()).toMatchObject({
      isSearching: false,
      searchCompleted: true,
      currentResponse: "Apple stock",
    });
  });

  test("the citations are shown, and end the search", async () => {
    const sources = [
      { url: "https://example.com", title: "Example Source" },
      { url: "https://test.com", title: "Test Source" },
    ];
    ask.llm.answer({
      events: [searching(), citations(sources), token("Result"), "[DONE]"],
    });

    await askWithSearch({ userPrompt: "Test search" });

    expect(ask.states()).toContainEqual(
      expect.objectContaining({
        citations: sources,
        isSearching: false,
        searchCompleted: true,
        currentResponse: "",
      }),
    );
    expect(ask.lastState()).toMatchObject({
      citations: sources,
      currentResponse: "Result",
    });
  });

  test("a query that is not text is ignored", async () => {
    ask.llm.answer({
      events: [searching({ entire: "json" }), token("Result"), "[DONE]"],
    });

    await askWithSearch({ userPrompt: "Test search" });

    expect(ask.states().map((state) => state.searchQuery)).not.toContainEqual({
      entire: "json",
    });
    expect(ask.lastState()).toMatchObject({
      searchQuery: null,
      currentResponse: "Result",
    });
  });

  test("a line that is not a known event is skipped", async () => {
    ask.llm.answer({
      events: ["not json", '{"unexpected":true}', token("Fine"), "[DONE]"],
    });

    await askWithSearch({ userPrompt: "Test search" });

    expect(ask.lastState().currentResponse).toBe("Fine");
    expect(ask.streamErrors()).toEqual([]);
  });

  test("a new question starts with no search shown", async () => {
    ask.llm.answer({
      events: [
        searching("old query"),
        citations([{ url: "https://a.com", title: "A" }]),
        "[DONE]",
      ],
    });
    await askWithSearch({ userPrompt: "First" });

    ask.llm.holdOpen({ events: [] });
    const second = askWithSearch({ userPrompt: "Second" });

    expect(ask.lastState()).toMatchObject({
      currentQuestion: "Second",
      isLoading: true,
      isSearching: false,
      searchCompleted: false,
      searchQuery: null,
      citations: [],
    });
    ask.askService.interruptStream();
    await second;
  });
});

describe("several searches in one answer", () => {
  test("show each query in turn, and keep the answer between them", async () => {
    ask.llm.answer({
      events: [
        searching("TSLA stock"),
        token("Tesla at $481. "),
        searching("Tesla AI news"),
        token("Tesla announced..."),
        "[DONE]",
      ],
    });

    await askWithSearch({ userPrompt: "Tell me about Tesla" });

    const queries = ask
      .states()
      .filter((state) => state.isSearching)
      .map((state) => state.searchQuery);
    expect(queries).toEqual(["TSLA stock", "Tesla AI news"]);
    expect(ask.lastState()).toMatchObject({
      searchQuery: "Tesla AI news",
      currentResponse: "Tesla at $481. Tesla announced...",
    });
  });

  test("show the final citations from every search", async () => {
    const sources = [
      { url: "https://a.com", title: "Source A" },
      { url: "https://b.com", title: "Source B" },
    ];
    ask.llm.answer({
      events: [
        searching("First query"),
        token("First result. "),
        searching("Second query"),
        token("Second result."),
        citations(sources),
        "[DONE]",
      ],
    });

    await askWithSearch({ userPrompt: "Complex query" });

    expect(ask.lastState()).toMatchObject({
      citations: sources,
      currentResponse: "First result. Second result.",
    });
  });
});
