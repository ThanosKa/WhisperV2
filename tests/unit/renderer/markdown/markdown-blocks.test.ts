import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { describe, expect, test } from "vitest";
import { markdownBlocks } from "@/renderer/shared/markdown/markdown-blocks";

const html = (text: string) =>
  renderToStaticMarkup(
    createElement(
      ReactMarkdown,
      { remarkPlugins: [remarkGfm, remarkBreaks] },
      text,
    ),
  );

const ANSWER = [
  "## Where it stands",
  "They want to renew.\nNot at the new price.",
  "- One\n- Two\n\n  still two\n\n- Three",
  "1. First\n\n2. Second",
  "| Plan | Price |\n| --- | --- |\n| Pro | €20 |",
  "```ts\nconst a = 1;\n\nconst b = 2;\n```",
  "> Quoted\n\n> Quoted again",
  "Done.",
];

describe("the blocks an answer is read in", () => {
  test("end at blank lines, and keep a list or a code block with blank lines whole", () => {
    expect(markdownBlocks(ANSWER.join("\n\n"))).toEqual([
      `${ANSWER[0]}\n`,
      `${ANSWER[1]}\n`,
      `${ANSWER[2]}\n\n${ANSWER[3]}\n`,
      `${ANSWER[4]}\n`,
      `${ANSWER[5]}\n`,
      "> Quoted\n",
      "> Quoted again\n",
      "Done.",
    ]);
  });

  test("a finished block stays the same while the text after it is written", () => {
    const text = ANSWER.join("\n\n");
    const last = `${ANSWER[0]}\n\n${ANSWER[1]}\n\n`.length;

    for (let end = last + 1; end <= text.length; end++)
      expect(markdownBlocks(text.slice(0, end)).slice(0, 2)).toEqual([
        `${ANSWER[0]}\n`,
        `${ANSWER[1]}\n`,
      ]);
  });

  test.each([
    ["a whole answer", ANSWER.join("\n\n")],
    ["nothing", ""],
    ["blank lines around the text", "\n\nOne\n\n\n\nTwo\n\n"],
    [
      "code indented in a list",
      "1. Run\n\n   ```sh\n   ls\n\n   pwd\n   ```\n\n2. Read",
    ],
    [
      "code that starts on a list line",
      "- ```sh\n  ls\n\n  pwd\n  ```\n\nAfter",
    ],
    [
      "code in a list closed at the margin",
      "- a\n  ```\ncode\n```\n\ntext\n\nmore",
    ],
    [
      "code that never closes",
      "Before\n\n```ts\nconst a = 1;\n\n# not a heading",
    ],
    [
      "a longer fence around a shorter one",
      "````md\n```\n\nin\n```\n````\n\nAfter",
    ],
    [
      "a link defined further down",
      "See [the plan][1].\n\nText\n\n[1]: https://example.com",
    ],
    ["a footnote", "Renew[^1].\n\nText\n\n[^1]: By March."],
    ["an HTML comment with blank lines", "<!-- a\n\nb -->\n\nAfter"],
    ["code by indentation", "Text\n\n    one\n\n    two\n\nAfter"],
    ["a line under a list", "- a\n- b\n\n---\n\nAfter"],
  ])("render as the whole text does: %s", (_name, text) => {
    expect(markdownBlocks(text).map(html).join("\n").trim()).toBe(
      html(text).trim(),
    );
  });
});
