import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { findLiterals, varReferences } from "@/tests/support/theme-css";

const ROOT = path.resolve(__dirname, "../../..");
const RENDERER = path.join(ROOT, "src/renderer");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

function themeTokens(): Map<string, string> {
  const css = read("src/renderer/styles/theme.css").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  return new Map(
    [...css.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map(
      ([, name = "", value = ""]) => [name, value.replace(/\s+/g, " ").trim()],
    ),
  );
}

describe("the theme file", () => {
  const tokens = themeTokens();

  test("src/renderer/DESIGN.md records every token of the theme file", () => {
    const design = read("src/renderer/DESIGN.md");
    const missing = [...tokens.keys()].filter(
      (name) => !design.includes(`--${name}`),
    );
    expect(missing).toEqual([]);
  });
});

function rendererFiles(extensions: string[]): string[] {
  return fs
    .readdirSync(RENDERER, { recursive: true, withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        extensions.some((extension) => entry.name.endsWith(extension)),
    )
    .filter(
      (entry) =>
        !path
          .relative(RENDERER, entry.parentPath)
          .split(path.sep)
          .includes("assets"),
    )
    .map((entry) =>
      path.relative(ROOT, path.join(entry.parentPath, entry.name)),
    )
    .sort();
}

const THEME_FILE = "src/renderer/styles/theme.css";
const TAILWIND_ENTRY = "src/renderer/styles/tailwind.css";
const reactCss = () =>
  rendererFiles([".css"]).filter((file) => file !== THEME_FILE);
const reactEntries = () => rendererFiles(["index.html"]);

const ARBITRARY_THEME_VALUE =
  /(?<![\w-])(?:bg|text|border(?:-[a-z]+)?|outline|ring|fill|stroke|from|via|to|decoration|caret|accent|shadow|text-shadow|drop-shadow|inset-shadow|rounded(?:-[a-z]+)?|font|duration|ease|animate)-\[[^\]]*\]|(?<![\w-])duration-\d+|#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/g;

function expectedTailwindNames(tokens: Iterable<string>): Map<string, string> {
  const names = new Map<string, string>();
  for (const token of tokens) {
    if (
      /^(transition|animation)-duration-/.test(token) ||
      token === "shadow-drop-glow"
    )
      continue;
    if (token === "shadow-text-glow") names.set("text-shadow-glow", token);
    else if (/^(radius|text|font|shadow|ease)-/.test(token))
      names.set(token, token);
    else names.set(`color-${token}`, token);
  }
  return names;
}

describe("the React windows", () => {
  const tokens = themeTokens();

  test("are found: the Tailwind entry and a window", () => {
    expect(reactCss()).toContain(TAILWIND_ENTRY);
    expect(reactEntries().length).toBeGreaterThanOrEqual(1);
  });

  test.each(reactCss())(
    "%s writes no color, shadow, radius, type or motion value itself",
    (file) => {
      const left = findLiterals({ css: read(file) }).map(
        (literal) => `${literal.property}: ${literal.text}`,
      );
      expect(left).toEqual([]);
    },
  );

  test.each(reactCss())(
    "%s reads only variables the theme file or its own @theme defines",
    (file) => {
      const css = read(file);
      const own = new Set(
        [...css.matchAll(/(--[\w-]+)\s*:/g)].map(([, name = ""]) =>
          name.slice(2),
        ),
      );
      const unknown = varReferences({ css }).filter(
        (name) =>
          !tokens.has(name) && !own.has(name) && !name.startsWith("tw-"),
      );
      expect(unknown).toEqual([]);
    },
  );

  test.each(rendererFiles([".tsx", ".ts"]))(
    "%s writes no theme value in its classes",
    (file) => {
      expect(read(file).match(ARBITRARY_THEME_VALUE) ?? []).toEqual([]);
    },
  );

  test("the Tailwind entry imports the theme file and gives Tailwind every token, and only those, by reference", () => {
    const entry = read(TAILWIND_ENTRY);
    expect(entry).toMatch(/@import ["']\.\/theme\.css["'];/);
    const block =
      /@theme inline reference \{([^}]*)\}/.exec(
        entry.replace(/\/\*[\s\S]*?\*\//g, ""),
      )?.[1] ?? "";
    const mapped = new Map(
      [...block.matchAll(/--([\w-]+)\s*:\s*var\(--([\w-]+)\)\s*;/g)].map(
        ([, name = "", token = ""]) => [name, token],
      ),
    );
    expect(mapped).toEqual(expectedTailwindNames(tokens.keys()));
  });

  test("the Tailwind entry leaves out Tailwind's own colors, radii, type, shadows, easings and preflight", () => {
    const entry = read(TAILWIND_ENTRY).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const namespace of [
      "color",
      "radius",
      "text",
      "font",
      "shadow",
      "text-shadow",
      "drop-shadow",
      "inset-shadow",
      "ease",
      "animate",
    ]) {
      expect(entry).toContain(`--${namespace}-*: initial;`);
    }
    expect(entry).not.toMatch(/@import ['"]tailwindcss['"]/);
    expect(entry).not.toContain("preflight");
  });

  test.each(reactEntries())(
    "%s loads a window CSS file that imports the Tailwind entry",
    (entry) => {
      const dir = path.dirname(entry);
      const windowCss = reactCss().filter((file) => path.dirname(file) === dir);
      expect(windowCss).not.toEqual([]);
      for (const file of windowCss)
        expect(read(file)).toMatch(
          /@import ["']\.\.\/styles\/tailwind\.css["'];/,
        );
    },
  );
});
