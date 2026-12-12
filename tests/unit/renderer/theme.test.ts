import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { findLiterals, varReferences } from "@/tests/support/theme-css";

const ROOT = path.resolve(__dirname, "../../..");
const RENDERER = path.join(ROOT, "src/renderer");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

function definedTokens(file: string): Map<string, string> {
  return new Map(
    [...withoutComments(read(file)).matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map(
      ([, name = "", value = ""]) => [name, value.replace(/\s+/g, " ").trim()],
    ),
  );
}

const themeTokens = () => definedTokens("src/renderer/styles/theme.css");

const KOSMOS_FILES = [
  "packages/ui/styles/kosmos.css",
  "packages/ui/styles/presets/soft.css",
];
const GLASS_FILE = "packages/ui/styles/glass.css";

const kosmosNames = () =>
  new Set(KOSMOS_FILES.flatMap((file) => [...definedTokens(file).keys()]));

const WHISPER_OVER_KOSMOS = ["font-sans", "font-mono"];

describe("the theme file", () => {
  const tokens = themeTokens();

  test("packages/ui/DESIGN.md records every token of the theme file", () => {
    const design = read("packages/ui/DESIGN.md");
    const missing = [...tokens.keys()].filter(
      (name) => !design.includes(`--${name}`),
    );
    expect(missing).toEqual([]);
  });

  test("uses no Kosmos name but the two font families", () => {
    const kosmos = kosmosNames();
    const tailwindNames = [...expectedTailwindNames(tokens.keys()).keys()];
    const clashes = [...new Set([...tokens.keys(), ...tailwindNames])].filter(
      (name) => kosmos.has(name),
    );
    expect(clashes.sort()).toEqual([...WHISPER_OVER_KOSMOS].sort());
  });
});

describe("the desktop glass", () => {
  const glass = definedTokens(GLASS_FILE);

  function opacityAt(level: "shell" | "solid", transparency: number): number {
    const formula = glass.get(`glass-${level}-opacity`) ?? "";
    const match =
      /^calc\(100% - var\(--glass-transparency\) \* ([\d.]+)% \/ ([\d.]+)\)$/.exec(
        formula,
      );
    expect(match, formula).not.toBeNull();
    const [, factor = "0", divisor = "1"] = match ?? [];
    return 100 - (transparency * Number(factor)) / Number(divisor);
  }

  test("is driven by one variable, --glass-transparency, 55 by default", () => {
    expect(glass.get("glass-transparency")).toBe("55");
    expect(glass.get("glass-shell-opacity")).toContain(
      "var(--glass-transparency)",
    );
    expect(glass.get("glass-solid-opacity")).toContain(
      "var(--glass-transparency)",
    );
  });

  test("mixes the preset's page color at 55% (shell) and 85% (solid) by default, solid at 0, and keeps the solid level more solid", () => {
    expect(opacityAt("shell", 55)).toBeCloseTo(55);
    expect(opacityAt("solid", 55)).toBeCloseTo(85);
    for (const level of ["shell", "solid"] as const)
      expect(opacityAt(level, 0)).toBe(100);
    for (const transparency of [0, 25, 55, 100])
      expect(opacityAt("solid", transparency)).toBeGreaterThanOrEqual(
        opacityAt("shell", transparency),
      );
    const css = withoutComments(read(GLASS_FILE));
    for (const level of ["shell", "solid"])
      expect(css).toMatch(
        new RegExp(
          String.raw`\[data-glass="${level}"\]\s*\{[^}]*color-mix\(\s*in oklab,\s*var\(--background\) var\(--glass-${level}-opacity\),\s*transparent\s*\)`,
        ),
      );
  });

  test("keeps the blur and the 1px edge on every shell, at every transparency", () => {
    const css = withoutComments(read(GLASS_FILE));
    const shared = /\[data-glass\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(shared).toContain("border: 1px solid var(--glass-edge)");
    expect(shared).toContain("backdrop-filter: var(--glass-blur)");
    expect(glass.get("glass-blur")).toBe("blur(20px) saturate(1.4)");
  });

  const SHELLS: Record<string, "shell" | "solid"> = {
    header: "shell",
    ask: "shell",
    listen: "shell",
    screenshot: "shell",
    settings: "solid",
    plan: "solid",
    "recovery-toast": "solid",
  };

  test.each(Object.entries(SHELLS))(
    "the %s window's outer shell is the %s glass",
    (window, level) => {
      const files = rendererFiles([".tsx"]).filter((file) =>
        file.startsWith(`src/renderer/${window}/`),
      );
      const levels = files.flatMap((file) =>
        [...read(file).matchAll(/data-glass="(\w+)"/g)].map(
          ([, found = ""]) => found,
        ),
      );
      expect(levels.length).toBeGreaterThan(0);
      expect(new Set(levels)).toEqual(new Set([level]));
    },
  );

  test("covers every window", () => {
    expect(
      rendererFiles(["index.html"])
        .map((entry) => path.basename(path.dirname(entry)))
        .sort(),
    ).toEqual(Object.keys(SHELLS).sort());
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
const THEME_RESET = "src/renderer/styles/theme-reset.css";
const reactCss = () =>
  rendererFiles([".css"]).filter((file) => file !== THEME_FILE);
const reactEntries = () => rendererFiles(["index.html"]);

const ARBITRARY_THEME_VALUE =
  /(?<![\w-])(?:bg|text|border(?:-[a-z]+)?|outline|ring|fill|stroke|from|via|to|decoration|caret|accent|shadow|text-shadow|drop-shadow|inset-shadow|rounded(?:-[a-z]+)?|font|duration|ease|animate)-\[[^\]]*\]|(?<![\w-])duration-\d+|#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/g;

function expectedTailwindNames(tokens: Iterable<string>): Map<string, string> {
  const names = new Map<string, string>();
  for (const token of tokens) {
    if (/^(transition|animation)-duration-/.test(token)) continue;
    if (token === "shadow-text-glow") names.set("text-shadow-glow", token);
    else if (/^(radius|text|font|shadow|ease)-/.test(token))
      names.set(token, token);
    else names.set(`color-${token}`, token);
  }
  return names;
}

describe("the React windows", () => {
  const tokens = themeTokens();
  const sharedNames = new Set([
    ...kosmosNames(),
    ...definedTokens(GLASS_FILE).keys(),
  ]);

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
    "%s reads only variables the theme file, Kosmos, the glass or its own @theme defines",
    (file) => {
      const css = read(file);
      const own = new Set(
        [...css.matchAll(/(--[\w-]+)\s*:/g)].map(([, name = ""]) =>
          name.slice(2),
        ),
      );
      const unknown = varReferences({ css }).filter(
        (name) =>
          !tokens.has(name) &&
          !sharedNames.has(name) &&
          !own.has(name) &&
          !name.startsWith("tw-"),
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

  test("the Tailwind entry imports the reset, Kosmos, the glass and the theme file, in that order", () => {
    const imports = [
      ...withoutComments(read(TAILWIND_ENTRY)).matchAll(
        /@import ["']([^"']+)["']/g,
      ),
    ].map(([, file = ""]) => file);
    const order = [
      "./theme-reset.css",
      "@whisper/ui/styles/kosmos.css",
      "@whisper/ui/styles/glass.css",
      "./theme.css",
    ].map((file) => imports.indexOf(file));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(imports).toContain("@fontsource-variable/geist-mono");
  });

  test("the Tailwind entry gives Tailwind every token, and only those, by reference", () => {
    const entry = read(TAILWIND_ENTRY);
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
    const reset = withoutComments(read(THEME_RESET));
    const entry = withoutComments(read(TAILWIND_ENTRY));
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
      expect(reset).toContain(`--${namespace}-*: initial;`);
    }
    expect(entry).not.toMatch(/@import ['"]tailwindcss['"]/);
    expect(entry).not.toContain("preflight");
  });

  test("every window but Ask and Listen imports Tailwind's preflight; Ask and Listen set their own base", () => {
    const PREFLIGHT =
      /@import ["']tailwindcss\/preflight\.css["'] layer\(base\);/;
    const OWN_BASE = ["ask", "listen"];
    for (const entry of reactEntries()) {
      const dir = path.dirname(entry);
      const windowCss = reactCss()
        .filter((file) => path.dirname(file) === dir)
        .map((file) => withoutComments(read(file)))
        .join("\n");
      if (OWN_BASE.includes(path.basename(dir)))
        expect(windowCss).not.toContain("preflight");
      else expect(windowCss).toMatch(PREFLIGHT);
    }
  });

  test.each(reactEntries())(
    "%s is dark: its <html> carries the .dark class",
    (entry) => {
      expect(read(entry)).toMatch(/<html class="dark">/);
    },
  );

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
