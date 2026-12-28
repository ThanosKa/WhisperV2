import { describe, expect, test } from "vitest";
import {
  conversationText,
  messageCopyText,
  screenshotLabel,
  sourceCards,
  stepsText,
  stepText,
} from "@/renderer/ask/ask-text";
import type { AskStep } from "@/shared/ask-thread";

const SOURCES = [
  { url: "https://weather.example/athens", title: "Athens weather" },
  { url: "https://news.example/heat", title: "" },
];

describe("the header copy button", () => {
  test("copies the thread as questions and answers, with each answer’s sources", () => {
    const text = conversationText({
      blocks: [
        { kind: "question", text: " Weather? " },
        { kind: "answer", text: "Sunny [1].", sources: SOURCES },
        { kind: "question", text: "And tomorrow?" },
        { kind: "answer", text: "Rain.", sources: null },
      ],
    });

    expect(text).toBe(
      [
        "Question: Weather?",
        "Answer: Sunny [1].",
        "",
        "Sources:",
        "- Athens weather: https://weather.example/athens",
        "- https://news.example/heat",
        "",
        "Question: And tomorrow?",
        "Answer: Rain.",
      ].join("\n"),
    );
  });

  test("an answer still waiting counts as an empty answer; an empty question is left out", () => {
    const text = conversationText({
      blocks: [
        { kind: "question", text: "Q" },
        { kind: "question", text: "   " },
        { kind: "waiting" },
      ],
    });

    expect(text).toBe("Question: Q\nAnswer:");
  });
});

describe("a message's copy button", () => {
  test("copies its text, trimmed, with its sources", () => {
    expect(messageCopyText({ text: "  Sunny.\n", sources: SOURCES })).toBe(
      "Sunny.\n\nSources:\n- Athens weather: https://weather.example/athens\n- https://news.example/heat",
    );
    expect(messageCopyText({ text: "Rain.", sources: null })).toBe("Rain.");
  });

  test("copies nothing for an empty message", () => {
    expect(messageCopyText({ text: " \n", sources: SOURCES })).toBeNull();
  });
});

describe("the labels", () => {
  test("the screenshot label gives the date and time it was taken", () => {
    expect(
      screenshotLabel({ timestamp: new Date(2026, 10, 29, 14, 5).getTime() }),
    ).toBe("Screenshot • Nov 29 2:05 PM");
    expect(
      screenshotLabel({ timestamp: new Date(2026, 0, 3, 9, 30).getTime() }),
    ).toBe("Screenshot • Jan 3 9:30 AM");
  });
});

describe("an answer's source list", () => {
  test("shows each source's site, and its URL when the title is blank", () => {
    expect(sourceCards({ sources: SOURCES })).toEqual([
      {
        id: "https://weather.example/athens",
        title: "Athens weather",
        url: "https://weather.example/athens",
        domain: "weather.example",
      },
      {
        id: "https://news.example/heat",
        title: "https://news.example/heat",
        url: "https://news.example/heat",
        domain: "news.example",
      },
    ]);
  });
});

describe("what a step says", () => {
  const search = (query: string | null, failed = false): AskStep => ({
    kind: "web_search",
    query,
    at: 0,
    failed,
  });
  const fetch = (url: string | null, failed = false): AskStep => ({
    kind: "web_fetch",
    url,
    at: 0,
    failed,
  });
  const read = (title: string): AskStep => ({
    kind: "read_conversation",
    title,
    at: 0,
    failed: false,
  });

  test("names the search, the page or the conversation, in plain words", () => {
    expect(stepText({ step: search("καιρός Αθήνα") })).toBe(
      "Searched the web for “καιρός Αθήνα”",
    );
    expect(
      stepText({ step: fetch("https://www.example.com/athens/?a=1") }),
    ).toBe("Read example.com/athens");
    expect(stepText({ step: read("Weekly sync") })).toBe("Read Weekly sync");
    expect(
      stepText({
        step: {
          kind: "search_conversations",
          query: "renewal",
          at: 0,
          failed: false,
        },
      }),
    ).toBe("Searched your conversations for “renewal”");
  });

  test("still reads as a sentence when the search or the address is unknown", () => {
    expect(stepText({ step: search(null) })).toBe("Searched the web");
    expect(stepText({ step: search(" ") })).toBe("Searched the web");
    expect(stepText({ step: fetch(null) })).toBe("Read a page");
    expect(stepText({ step: fetch("not a url", true) })).toBe(
      "Couldn’t open a page",
    );
  });

  test("says what did not work", () => {
    expect(stepText({ step: search("rates", true) })).toBe(
      "Couldn’t search the web for “rates”",
    );
  });

  test("sums a row up in one short line, with what failed apart", () => {
    expect(stepsText({ steps: [search("a")] })).toEqual({
      done: "Searched the web",
      failed: "",
    });
    expect(
      stepsText({
        steps: [
          search("a"),
          search("b"),
          { kind: "search_conversations", query: "a", at: 0, failed: false },
          fetch("https://a.example"),
          fetch("https://b.example"),
          fetch("https://c.example", true),
          read("Weekly sync"),
        ],
      }),
    ).toEqual({
      done: "Searched your conversations and the web, read a conversation and 2 pages",
      failed: "1 step didn’t work",
    });
    expect(
      stepsText({ steps: [search("a", true), search("b", true)] }),
    ).toEqual({ done: "", failed: "2 steps didn’t work" });
  });
});
