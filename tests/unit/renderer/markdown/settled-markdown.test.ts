import { describe, expect, test } from "vitest";
import { settledMarkdown } from "@/renderer/shared/markdown/settled-markdown";

describe("an answer while it is still being written", () => {
  test("a table waits until the row under its header is complete", () => {
    const intro = "Quota by project:\n";
    const table = "\n| Project | Quota |\n| :-- | --: |\n| Kiln | 5% |";
    const separatorEnd = table.indexOf("\n| Kiln") + 1;
    for (let end = 2; end < separatorEnd; end += 1)
      expect(settledMarkdown(intro + table.slice(0, end)).trimEnd()).toBe(
        intro.trimEnd(),
      );
    for (let end = separatorEnd; end <= table.length; end += 1)
      expect(settledMarkdown(intro + table.slice(0, end))).toBe(
        intro + table.slice(0, end),
      );
  });

  test("lines that start with a bar but are not a table come back", () => {
    const text = "| one\n| two\n| three";
    expect(settledMarkdown(text)).toBe(text);
  });

  test.each(["#", "### ", "-", "- ", "- [", "- [x] ", "1.", "> ", "**"])(
    "the mark %j waits for its text",
    (mark) => {
      expect(settledMarkdown(`Done.\n${mark}`)).toBe("Done.");
    },
  );

  test.each(["# T", "- a", "- [x] a", "1. a", "> a", "**a"])(
    "%j shows as soon as it has text",
    (line) => {
      expect(settledMarkdown(`Done.\n${line}`)).toBe(`Done.\n${line}`);
    },
  );

  test("a code fence waits for its language, then code comes through as written", () => {
    const code = "Run:\n```md\n| a\n# b\n- ";
    expect(settledMarkdown("Run:\n``")).toBe("Run:");
    expect(settledMarkdown("Run:\n```typ")).toBe("Run:");
    expect(settledMarkdown(code)).toBe(code);
    expect(settledMarkdown("```md\n# b\n``")).toBe("```md\n# b");
    expect(settledMarkdown("```md\n# b\n```")).toBe("```md\n# b\n```");
  });

  test("the text of a link shows without its bracket until the address arrives", () => {
    expect(settledMarkdown("See [plan limits]")).toBe("See plan limits");
    expect(settledMarkdown("See [plan limits](https://acme.example)")).toBe(
      "See [plan limits](https://acme.example)",
    );
    expect(settledMarkdown("Read `items[index]")).toBe("Read `items[index]");
    expect(settledMarkdown("Source [1]")).toBe("Source [1]");
  });
});
