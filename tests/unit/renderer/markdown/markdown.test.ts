import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Markdown } from "@/renderer/shared/markdown/markdown";

const rendered = ({ text }: { text: string }) =>
  renderToStaticMarkup(createElement(Markdown, { text }));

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
