import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import {
  colorDifferenceOver,
  parseCssColor,
  type Rgba,
} from "@/tests/support/color-difference";
import { findLiterals, varReferences } from "@/tests/support/theme-css";

const ROOT = path.resolve(__dirname, "../../..");
const RENDERER = path.join(ROOT, "src/renderer");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

const BEFORE_FILE = "tests/unit/renderer/theme-literals.before.json";
const Before = z.object({
  merges: z.array(z.object({ from: z.string(), token: z.string() })),
});

const SURFACES: Rgba[] = [
  { r: 0, g: 0, b: 0, alpha: 1 },
  { r: 255, g: 255, b: 255, alpha: 1 },
  { r: 102, g: 102, b: 102, alpha: 1 },
];
const MERGE_LIMIT = 2;

const THEME_FILE = "src/renderer/styles/theme.css";
const PRESET_DIR = "src/renderer/styles/presets";

function tokensOf({ css }: { css: string }): Map<string, string> {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return new Map(
    [...code.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map(
      ([, name = "", value = ""]) => [name, value.replace(/\s+/g, " ").trim()],
    ),
  );
}

const presetFiles = () =>
  fs
    .readdirSync(path.join(ROOT, PRESET_DIR))
    .filter((file) => file.endsWith(".css"))
    .sort();
const presetTokens = (file: string) =>
  tokensOf({ css: read(path.join(PRESET_DIR, file)) });

function activePresets(): string[] {
  return [
    ...read(THEME_FILE).matchAll(
      /@import ["']\.\/presets\/([\w-]+\.css)["'];/g,
    ),
  ].map(([, file = ""]) => file);
}

function themeTokens({ preset }: { preset: string }): Map<string, string> {
  return new Map([
    ...tokensOf({ css: read(THEME_FILE) }),
    ...presetTokens(preset),
  ]);
}

const activeThemeTokens = () =>
  themeTokens({ preset: activePresets()[0] ?? "" });

const MIX_WITH_TRANSPARENT =
  /^color-mix\(in srgb, var\(--([\w-]+)\) ([\d.]+)%, transparent\)$/;

function resolveColor({
  value,
  tokens,
}: {
  value: string;
  tokens: Map<string, string>;
}): Rgba | undefined {
  const mix = MIX_WITH_TRANSPARENT.exec(value);
  if (!mix) return parseCssColor(value);
  const base = resolveColor({ value: tokens.get(mix[1] ?? "") ?? "", tokens });
  return base && { ...base, alpha: (base.alpha * Number(mix[2])) / 100 };
}

function worstDifference({
  first,
  second,
}: {
  first: Rgba;
  second: Rgba;
}): number {
  return Math.max(
    ...SURFACES.map((surface) =>
      colorDifferenceOver({ first, second, surface }),
    ),
  );
}

describe("the theme file", () => {
  const before = Before.parse(JSON.parse(read(BEFORE_FILE)));

  test("every recorded merge is under the limit over every surface, with the Original preset", () => {
    const tokens = themeTokens({ preset: "original.css" });
    const over = before.merges.flatMap((merge) => {
      const from = parseCssColor(merge.from);
      const to = resolveColor({ value: tokens.get(merge.token) ?? "", tokens });
      if (!from || !to)
        return [`${merge.from} -> --${merge.token}: not a color`];
      const difference = worstDifference({ first: from, second: to });
      return difference < MERGE_LIMIT
        ? []
        : [`${merge.from} -> --${merge.token}: ΔE ${difference.toFixed(2)}`];
    });
    expect(over).toEqual([]);
  });

  test("src/renderer/DESIGN.md records every token of the theme file and its presets", () => {
    const design = read("src/renderer/DESIGN.md");
    const names = new Set([
      ...tokensOf({ css: read(THEME_FILE) }).keys(),
      ...presetFiles().flatMap((file) => [...presetTokens(file).keys()]),
    ]);
    const missing = [...names].filter((name) => !design.includes(`--${name}`));
    expect(missing).toEqual([]);
  });
});

const SOFT = {
  foreground: "#eceef2",
  "muted-foreground": "#a0a7b3",
  "gray-11": "#15171c",
  "blue-500": "oklch(0.55 0.2 262)",
  "system-blue": "oklch(0.537 0.232 261.9)",
  "blue-400": "#6ea1ff",
  "radius-lg": "16px",
  "radius-pill": "9999px",
};

describe("the presets", () => {
  test("the theme file imports exactly one preset, Soft", () => {
    expect(activePresets()).toEqual(["soft.css"]);
  });

  test("keeps Original and Soft side by side", () => {
    expect(presetFiles()).toEqual(["original.css", "soft.css"]);
  });

  test("Soft carries Kosmos Soft's dark values", () => {
    expect(Object.fromEntries(presetTokens("soft.css"))).toMatchObject(SOFT);
  });

  test("the glass keeps its opacity under every preset", () => {
    const shared = tokensOf({ css: read(THEME_FILE) });
    expect(shared.get("background")).toBe(
      "color-mix(in srgb, var(--gray-11) 55%, transparent)",
    );
  });

  test("every preset sets the same variables", () => {
    const [first = [], ...rest] = presetFiles().map((file) =>
      [...presetTokens(file).keys()].sort(),
    );
    expect(first.length).toBeGreaterThan(0);
    for (const names of rest) expect(names).toEqual(first);
  });

  test.each(presetFiles())(
    "%s sets no variable the theme file also sets",
    (file) => {
      const shared = tokensOf({ css: read(THEME_FILE) });
      const both = [...presetTokens(file).keys()].filter((name) =>
        shared.has(name),
      );
      expect(both).toEqual([]);
    },
  );

  test.each(presetFiles())(
    "%s gives every variable the theme file reads",
    (file) => {
      const tokens = themeTokens({ preset: file });
      const unknown = varReferences({ css: read(THEME_FILE) }).filter(
        (name) => !tokens.has(name),
      );
      expect(unknown).toEqual([]);
    },
  );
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

const TAILWIND_ENTRY = "src/renderer/styles/tailwind.css";
const reactCss = () =>
  rendererFiles([".css"]).filter(
    (file) =>
      file !== THEME_FILE &&
      file !== "src/renderer/styles/glass-bypass.css" &&
      path.dirname(file) !== PRESET_DIR,
  );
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
  const tokens = activeThemeTokens();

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
