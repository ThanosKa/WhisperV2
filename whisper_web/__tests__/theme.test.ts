import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const appDir = path.resolve(__dirname, "../app");
const uiDir = path.resolve(__dirname, "../../packages/ui");
const readCss = (name: string) => readFileSync(path.join(appDir, name), "utf8");
const readUi = (name: string) => readFileSync(path.join(uiDir, name), "utf8");

const declaredNames = (css: string) =>
  new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map(([, name = ""]) => name));

function blockOf({ css, selector }: { css: string; selector: string }) {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return "";
  return css.slice(start, css.indexOf("\n}", start));
}

const kosmos = readUi("styles/kosmos.css");
const preset = readUi("styles/presets/soft.css");
const kosmosNames = new Set([
  ...declaredNames(kosmos),
  ...declaredNames(preset),
]);

describe("dashboard theme on Kosmos", () => {
  const globals = readCss("globals.css");
  const theme = readCss("theme.css");

  it("imports Kosmos with the Soft preset, then the page tokens", () => {
    expect(kosmos).toMatch(/@import "\.\/presets\/soft\.css";\s*$/);
    const kosmosAt = globals.indexOf('@import "@whisper/ui/styles/kosmos.css"');
    const themeAt = globals.indexOf('@import "./theme.css"');
    expect(kosmosAt).toBeGreaterThan(-1);
    expect(themeAt).toBeGreaterThan(kosmosAt);
  });

  it("leaves every Kosmos name to the preset: theme.css and globals.css redefine none", () => {
    expect(kosmosNames.has("--background")).toBe(true);
    const redefined = [
      ...declaredNames(theme),
      ...declaredNames(globals),
    ].filter((name) => kosmosNames.has(name));
    expect(redefined).toEqual([]);
  });

  it("points every page color at a Kosmos variable, so pages follow the preset in light and dark", () => {
    const pageColors = [
      ...blockOf({ css: theme, selector: "@theme inline" }).matchAll(
        /(--color-[\w-]+)\s*:\s*([^;]+);/g,
      ),
    ];
    expect(pageColors.length).toBeGreaterThan(10);
    const literal = pageColors
      .filter(([, , value = ""]) => /#|rgb|hsl|oklch/.test(value))
      .map(([, name]) => name);
    expect(literal).toEqual([]);
    const unknown = pageColors.flatMap(([, , value = ""]) =>
      [...value.matchAll(/var\((--[\w-]+)\)/g)]
        .map(([, name = ""]) => name)
        .filter((name) => !kosmosNames.has(name)),
    );
    expect(unknown).toEqual([]);
  });
});

const KOSMOS_UTILITIES: {
  pattern: RegExp;
  variable: (name: string) => string;
}[] = [
  {
    pattern:
      /\b(?:bg|text|border|ring|outline|fill|stroke)-(tint-[a-z]+(?:-(?:border|hover|foreground|dot|solid))?|scrim|success|warning|primary-hover|thumb|scrollbar-thumb|accent-text)\b/g,
    variable: (name) => `--color-${name}`,
  },
  {
    pattern:
      /\bshadow-(control|primary-hover|primary|card|popover|modal|inset|lift|thumb|field)\b/g,
    variable: (name) => `--shadow-${name}`,
  },
  {
    pattern: /\btext-(caption|small|body|title|heading|display|hero|lead)\b/g,
    variable: (name) => `--text-${name}`,
  },
  {
    pattern: /\bduration-(instant|fast|base|overlay|slow|reveal)\b/g,
    variable: (name) => `--transition-duration-${name}`,
  },
  {
    pattern: /\bease-(power3-out|smooth-in-out)\b/g,
    variable: (name) => `--ease-${name}`,
  },
];

describe("Kosmos tokens and the shared components", () => {
  const componentsDir = path.join(uiDir, "components");
  const components = readdirSync(componentsDir)
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .map((file) => readFileSync(path.join(componentsDir, file), "utf8"))
    .join("\n");

  it("defines every Kosmos token the components in @whisper/ui read", () => {
    const needed = new Set(
      KOSMOS_UTILITIES.flatMap(({ pattern, variable }) =>
        [...components.matchAll(pattern)].map(([, name = ""]) =>
          variable(name),
        ),
      ),
    );
    expect(needed.size).toBeGreaterThan(0);
    const missing = [...needed].filter((name) => !kosmosNames.has(name));
    expect(missing).toEqual([]);
  });
});

const TAILWIND_PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const OWN_VALUE = new RegExp(
  String.raw`(?<![\w-])(?:bg|text|border|ring|outline|divide|fill|stroke|from|via|to|decoration|placeholder|caret|accent)-(?:(?:${TAILWIND_PALETTE})-\d+|black|white)(?![\w-])` +
    String.raw`|(?<![\w-])(?:bg|text|border|ring|outline|fill|stroke|shadow|from|via|to)-\[(?:#|rgb|hsl|oklch|color)` +
    String.raw`|(?<![\w-])shadow-\[[^\]]*\d` +
    String.raw`|(?<![\w-])rounded(?:-[a-z]{1,2})?-\[\d` +
    String.raw`|(?<![\w-])rounded(?=["'\x60\s])` +
    String.raw`|#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(`,
  "g",
);

function sourceFiles({ dir }: { dir: string }): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles({ dir: full });
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")
      ? [full]
      : [];
  });
}

describe("pages and dashboard components", () => {
  it("write no color, shadow or radius of their own: each reads a theme token", () => {
    const files = [
      ...sourceFiles({ dir: appDir }),
      ...sourceFiles({ dir: path.resolve(__dirname, "../components") }),
    ];
    expect(files.length).toBeGreaterThan(10);
    const hits = files.flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(OWN_VALUE)].map(
        ([match]) => `${path.relative(appDir, file)}: ${match}`,
      ),
    );
    expect(hits).toEqual([]);
  });
});
