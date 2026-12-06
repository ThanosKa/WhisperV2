import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { token } from "@/tests/support/fake-llm";
import { createAskSetup } from "./ask-setup";

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
  ask = createAskSetup();
});

afterEach(() => ask.close());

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
  ask.askService.askFromAskWindow({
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

    await ask.askService.askFromSummary({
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
    await ask.askService.askFromSummary({
      userPrompt: "🌐 Search: Latest Stock Price",
    });

    expect(firstPayload()).toMatchObject({
      profile: "meeting_search",
      forceSearch: true,
      userContent: "Latest Stock Price",
    });
  });
});

const answers = () => ask.states().map(({ thread }) => thread.at(-1)?.answer);

describe("the search events the Ask window is sent", () => {
  test('"searching" shows the search, with its query once the server names it', async () => {
    ask.llm.answer({
      events: [searching(), searching("Apple stock"), "[DONE]"],
    });

    await askWithSearch({ userPrompt: "Test search" });

    expect(answers()).toContainEqual({
      kind: "streaming",
      text: "",
      citations: [],
      searching: true,
      searchQueries: [],
    });
    expect(answers()).toContainEqual({
      kind: "streaming",
      text: "",
      citations: [],
      searching: true,
      searchQueries: ["Apple stock"],
    });
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "",
      citations: [],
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

    expect(answers()).toContainEqual(
      expect.objectContaining({ searching: false, text: "Apple" }),
    );
    expect(ask.answerText()).toBe("Apple stock");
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

    expect(answers()).toContainEqual(
      expect.objectContaining({
        citations: sources,
        searching: false,
        text: "",
      }),
    );
    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Result",
      citations: sources,
    });
  });

  test("a citation without a title or a valid URL is dropped where the stream is read", async () => {
    ask.llm.answer({
      events: [
        JSON.stringify({
          citations: [
            { url: "not a url", title: "Broken" },
            { url: "https://ok.com", title: "Kept", snippet: "extra" },
            { url: "https://untitled.com" },
            "a string",
          ],
        }),
        token("Result"),
        "[DONE]",
      ],
    });

    await askWithSearch({ userPrompt: "Test search" });

    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Result",
      citations: [{ url: "https://ok.com", title: "Kept" }],
    });
  });

  test("a query that is not text is ignored", async () => {
    ask.llm.answer({
      events: [searching({ entire: "json" }), token("Result"), "[DONE]"],
    });

    await askWithSearch({ userPrompt: "Test search" });

    expect(answers()).toContainEqual(
      expect.objectContaining({ searching: true, searchQueries: [] }),
    );
    expect(ask.answerText()).toBe("Result");
  });

  test("a line that is not a known event is skipped", async () => {
    ask.llm.answer({
      events: ["not json", '{"unexpected":true}', token("Fine"), "[DONE]"],
    });

    await askWithSearch({ userPrompt: "Test search" });

    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "Fine",
      citations: [],
    });
  });

  test("a new question is a new turn, with no search shown, below the first", async () => {
    const sources = [{ url: "https://a.com", title: "A" }];
    ask.llm.answer({
      events: [searching("old query"), citations(sources), "[DONE]"],
    });
    await askWithSearch({ userPrompt: "First" });

    ask.llm.holdOpen({ events: [] });
    const second = askWithSearch({ userPrompt: "Second" });

    expect(ask.lastState().thread).toEqual([
      expect.objectContaining({
        question: "First",
        answer: { kind: "done", text: "", citations: sources },
      }),
      expect.objectContaining({
        question: "Second",
        answer: { kind: "waiting" },
      }),
    ]);
    ask.askService.interruptStream();
    await second;
  });

  test("a new question while one streams marks the first interrupted", async () => {
    ask.llm.holdOpen({ events: [token("Half")] });
    const first = askWithSearch({ userPrompt: "First" });
    await expect.poll(() => ask.answerText()).toBe("Half");

    ask.llm.answer({ events: [token("Second answer"), "[DONE]"] });
    await askWithSearch({ userPrompt: "Second" });
    await first;

    expect(ask.lastState().thread.map(({ answer }) => answer)).toEqual([
      { kind: "interrupted", text: "Half", citations: [] },
      { kind: "done", text: "Second answer", citations: [] },
    ]);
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

    const searches = answers().flatMap((answer) =>
      answer?.kind === "streaming" && answer.searching
        ? [answer.searchQueries]
        : [],
    );
    expect(searches).toEqual([["TSLA stock"], ["TSLA stock", "Tesla AI news"]]);
    expect(ask.answerText()).toBe("Tesla at $481. Tesla announced...");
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

    expect(ask.lastTurn().answer).toEqual({
      kind: "done",
      text: "First result. Second result.",
      citations: sources,
    });
  });
});
