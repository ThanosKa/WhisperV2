import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const appDir = path.resolve(__dirname, "../app");
const uiDir = path.resolve(__dirname, "../components/ui");
const readCss = (name: string) => readFileSync(path.join(appDir, name), "utf8");

function declarationsOf({ css, selector }: { css: string; selector: string }) {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return new Map<string, string>();
  const end = css.indexOf("}", start);
  const body = css.slice(start + selector.length + 2, end);
  return new Map(
    [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(
      ([, name = "", value = ""]) => [name, value.trim()] as const,
    ),
  );
}

const LIGHT = {
  "--background": "hsl(0 0% 100%)",
  "--foreground": "hsl(0 0% 3.9%)",
  "--card": "hsl(0 0% 100%)",
  "--card-foreground": "hsl(0 0% 3.9%)",
  "--popover": "hsl(0 0% 100%)",
  "--popover-foreground": "hsl(0 0% 3.9%)",
  "--primary": "hsl(0 0% 9%)",
  "--primary-foreground": "hsl(0 0% 98%)",
  "--secondary": "hsl(0 0% 96.1%)",
  "--secondary-foreground": "hsl(0 0% 9%)",
  "--muted": "hsl(0 0% 96.1%)",
  "--muted-foreground": "hsl(0 0% 45.1%)",
  "--accent": "hsl(0 0% 96.1%)",
  "--accent-foreground": "hsl(0 0% 9%)",
  "--destructive": "hsl(0 84.2% 60.2%)",
  "--border": "hsl(0 0% 89.8%)",
  "--input": "hsl(0 0% 89.8%)",
  "--ring": "hsl(0 0% 3.9%)",
  "--chart-1": "hsl(12 76% 61%)",
  "--chart-2": "hsl(173 58% 39%)",
  "--chart-3": "hsl(197 37% 24%)",
  "--chart-4": "hsl(43 74% 66%)",
  "--chart-5": "hsl(27 87% 67%)",
  "--radius": "0.5rem",
};
const DARK = {
  "--background": "hsl(0 0% 3.9%)",
  "--foreground": "hsl(0 0% 98%)",
  "--card": "hsl(0 0% 3.9%)",
  "--card-foreground": "hsl(0 0% 98%)",
  "--popover": "hsl(0 0% 3.9%)",
  "--popover-foreground": "hsl(0 0% 98%)",
  "--primary": "hsl(0 0% 98%)",
  "--primary-foreground": "hsl(0 0% 9%)",
  "--secondary": "hsl(0 0% 14.9%)",
  "--secondary-foreground": "hsl(0 0% 98%)",
  "--muted": "hsl(0 0% 14.9%)",
  "--muted-foreground": "hsl(0 0% 63.9%)",
  "--accent": "hsl(0 0% 14.9%)",
  "--accent-foreground": "hsl(0 0% 98%)",
  "--destructive": "hsl(0 62.8% 30.6%)",
  "--border": "hsl(0 0% 14.9%)",
  "--input": "hsl(0 0% 14.9%)",
  "--ring": "hsl(0 0% 83.1%)",
  "--chart-1": "hsl(220 70% 50%)",
  "--chart-2": "hsl(160 60% 45%)",
  "--chart-3": "hsl(30 80% 55%)",
  "--chart-4": "hsl(280 65% 60%)",
  "--chart-5": "hsl(340 75% 55%)",
};

describe("dashboard theme file", () => {
  const theme = readCss("theme.css");

  it("keeps the light values under the Kosmos variable names", () => {
    const light = declarationsOf({ css: theme, selector: ":root" });
    expect(Object.fromEntries(light)).toMatchObject(LIGHT);
  });

  it("keeps the dark values under the Kosmos variable names", () => {
    const dark = declarationsOf({ css: theme, selector: ".dark" });
    expect(Object.fromEntries(dark)).toMatchObject(DARK);
  });

  it("points every Tailwind color at its variable without wrapping it in hsl()", () => {
    const mapped = declarationsOf({ css: theme, selector: "@theme inline" });
    for (const name of Object.keys(LIGHT).filter((n) => n !== "--radius")) {
      expect(mapped.get(`--color-${name.slice(2)}`)).toBe(`var(${name})`);
    }
  });

  it("is the one place the values live: globals.css defines none of them", () => {
    const globals = readCss("globals.css");
    expect(globals).toMatch(/@import ["']\.\/theme\.css["']/);
    expect(globals).not.toMatch(/hsl\(var\(/);
    expect(globals).not.toMatch(
      /--(background|foreground|primary|border|chart-1|radius):/,
    );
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

describe("dashboard theme file and the Kosmos components", () => {
  const theme = readCss("theme.css");
  const components = readdirSync(uiDir)
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
    .map((file) => readFileSync(path.join(uiDir, file), "utf8"))
    .join("\n");

  it("defines every Kosmos token the components in components/ui read", () => {
    const needed = new Set(
      KOSMOS_UTILITIES.flatMap(({ pattern, variable }) =>
        [...components.matchAll(pattern)].map(([, name = ""]) =>
          variable(name),
        ),
      ),
    );
    expect(needed.size).toBeGreaterThan(0);
    const missing = [...needed].filter(
      (name) => !new RegExp(`${name}\\s*:`).test(theme),
    );
    expect(missing).toEqual([]);
  });

  it("lets the Kosmos type roles inherit the dashboard letter spacing", () => {
    expect(theme).not.toMatch(/--text-[a-z]+--letter-spacing/);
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

const kosmosPrototypeSourceDir = "_kosmos";

function sourceFiles({ dir }: { dir: string }): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())
      return full === uiDir || entry.name === kosmosPrototypeSourceDir
        ? []
        : sourceFiles({ dir: full });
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
