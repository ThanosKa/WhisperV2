import { describe, expect, test } from "vitest";
import {
  codeColorsFor,
  languageName,
  loadCodeColors,
  onCodeColorsReady,
} from "@/renderer/shared/markdown/highlight-code";

describe("the colors of a code block", () => {
  test("a language has the name people know it by", () => {
    expect(languageName("ts")).toBe("TypeScript");
    expect(languageName("SH")).toBe("Bash");
    expect(languageName("elixir")).toBe("elixir");
  });

  test("a language has no colors until it loads, and says when it is ready", async () => {
    let calls = 0;
    const stop = onCodeColorsReady(() => {
      calls += 1;
    });
    expect(codeColorsFor("ts")).toBeNull();

    await Promise.all([loadCodeColors("ts"), loadCodeColors("typescript")]);
    stop();

    const code = 'const plan = "scale";\n\n// 8M events';
    const lines = codeColorsFor("ts")?.(code) ?? [];
    expect(calls).toBe(1);
    expect(
      lines.map((line) => line.map(({ text }) => text).join("")).join("\n"),
    ).toBe(code);
    expect(lines[0]?.[0]?.color).toBeDefined();
  });

  test("an unknown language stays plain", async () => {
    await loadCodeColors("elixir");

    expect(codeColorsFor("elixir")).toBeNull();
    expect(codeColorsFor(undefined)).toBeNull();
  });
});
