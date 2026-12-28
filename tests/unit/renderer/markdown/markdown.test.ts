import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Markdown } from "@/renderer/shared/markdown/markdown";

const rendered = ({
  text,
  streaming = false,
}: {
  text: string;
  streaming?: boolean;
}) => renderToStaticMarkup(createElement(Markdown, { text, streaming }));

describe("an image in an answer", () => {
  test.each([
    { text: "![chart](https://example.com/a.png)", label: "chart" },
    {
      text: "![](https://example.com/a.png)",
      label: "https://example.com/a.png",
    },
  ])(
    "shows as a link to it, named by its alt text or else its address: $text",
    ({ text, label }) => {
      const html = rendered({ text });

      expect(html).not.toContain("<img");
      expect(html).toContain(
        `<a href="https://example.com/a.png" target="_blank" rel="noopener noreferrer">${label}</a>`,
      );
    },
  );
});

describe("the blocks of an answer", () => {
  test("code shows the name of its language and its text as written", () => {
    const html = rendered({ text: "```sh\nls <dir>\n```" });

    expect(html).toContain(">Bash<");
    expect(html).toContain("ls &lt;dir&gt;");
  });

  test("code with no language is called Code", () => {
    expect(rendered({ text: "```\nplain\n```" })).toContain(">Code<");
  });

  test("a task list says which tasks are done", () => {
    const html = rendered({ text: "- [x] Send it\n- [ ] Call Dana" });

    expect(html).not.toContain("<input");
    expect(html).toMatch(/Done:.*Send it.*Not done:.*Call Dana/s);
  });

  test("half-written marks wait only while the answer is being written", () => {
    const text = "Plans:\n| Plan | Pri";

    expect(rendered({ text, streaming: true })).not.toContain("| Plan");
    expect(rendered({ text })).toContain("| Plan");
  });
});

describe("the words of an answer being written", () => {
  const words = (html: string) =>
    [...html.matchAll(/<span class="new-word">([^<]*)<\/span>/g)].map(
      ([, word]) => word,
    );

  test("each comes in its own span, and code stays whole", () => {
    const html = rendered({
      text: "Ask **Dana** first\n\nRun `pnpm check` now",
      streaming: true,
    });

    expect(words(html)).toEqual(["Ask", "Dana", "first", "Run", "now"]);
    expect(html).toContain("<code>pnpm check</code>");
  });

  test("a finished answer, such as one from a past chat, has none", () => {
    expect(words(rendered({ text: "Ask **Dana** first" }))).toEqual([]);
  });

  test("a list keeps its shape when a blank line comes between its items, so its words are not new again", () => {
    const first = /<li>\s*<p>(?:(?!<\/p>).)*Send(?:(?!<\/p>).)*<\/p>/s;

    expect(rendered({ text: "- Send it", streaming: true })).toMatch(first);
    expect(
      rendered({ text: "- Send it\n\n- Call Dana", streaming: true }),
    ).toMatch(first);
  });
});

describe("raw HTML in an answer", () => {
  test("shows as the text it is, except a <br>, which breaks the line", () => {
    const html = renderToStaticMarkup(
      createElement(Markdown, {
        text: "one<br>two <b>three</b>\n\n<div>block</div>",
      }),
    );
    expect(html).toContain("one<br/>");
    expect(html).toContain("&lt;b&gt;three&lt;/b&gt;");
    expect(html).toContain("&lt;div&gt;block&lt;/div&gt;");
  });

  test("a javascript link has no address", () => {
    const html = renderToStaticMarkup(
      createElement(Markdown, { text: "[open](javascript:alert(1))" }),
    );
    expect(html).not.toContain("javascript:");
  });
});
