import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const appDir = path.resolve(__dirname, "../app");
const presetDir = path.join(appDir, "presets");
const uiDir = path.resolve(__dirname, "../components/ui");
const readCss = (name: string) => readFileSync(path.join(appDir, name), "utf8");

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function declarationsOf({ css, selector }: { css: string; selector: string }) {
  const blocks = css.matchAll(
    new RegExp(`^${escape(selector)} \\{\\n([\\s\\S]*?)^\\}`, "gm"),
  );
  return new Map(
    [...blocks].flatMap(([, body = ""]) =>
      [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(
        ([, name = "", value = ""]) =>
          [name, value.replace(/\s+/g, " ").trim()] as const,
      ),
    ),
  );
}

const presetFiles = readdirSync(presetDir).filter((file) =>
  file.endsWith(".css"),
);
const isPresetOwnHelper = ({ name, file }: { name: string; file: string }) =>
  name.startsWith(`--${path.basename(file, ".css")}-`);
const readPreset = (file: string) =>
  readFileSync(path.join(presetDir, file), "utf8");

const SOFT_LIGHT = {
  "--radius": "1rem",
  "--background": "#f5f6f8",
  "--foreground": "#1c1f24",
  "--card": "#ffffff",
  "--primary": "oklch(0.537 0.232 261.9)",
  "--primary-foreground": "#ffffff",
  "--muted": "#eef0f3",
  "--muted-foreground": "#5f6670",
  "--border": "#e8eaee",
  "--input": "#dfe2e7",
  "--ring": "#1f6bff",
  "--accent-text": "oklch(0.537 0.232 261.9)",
  "--sidebar-border": "transparent",
};
const SOFT_DARK = {
  "--background": "#15171c",
  "--card": "#1d2027",
  "--popover": "#22262e",
  "--primary": "oklch(0.55 0.2 262)",
  "--ring": "#6ea1ff",
};

const ORIGINAL_LIGHT = {
  "--radius": "0.5rem",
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
};
const ORIGINAL_DARK = {
  "--background": "hsl(0 0% 3.9%)",
  "--foreground": "hsl(0 0% 98%)",
  "--primary": "hsl(0 0% 98%)",
  "--primary-foreground": "hsl(0 0% 9%)",
  "--muted-foreground": "hsl(0 0% 63.9%)",
  "--destructive": "hsl(0 62.8% 30.6%)",
  "--border": "hsl(0 0% 14.9%)",
  "--ring": "hsl(0 0% 83.1%)",
};

describe("dashboard theme file and its presets", () => {
  const theme = readCss("theme.css");

  it("imports exactly one preset, Soft", () => {
    const imports = [
      ...theme.matchAll(/@import ["']\.\/presets\/([\w-]+\.css)["']/g),
    ];
    expect(imports.map(([, file]) => file)).toEqual(["soft.css"]);
  });

  it("keeps Original and Soft side by side", () => {
    expect(presetFiles.sort()).toEqual(["original.css", "soft.css"]);
  });

  it.each([":root", ".dark", "@theme", "@theme inline"])(
    "has every preset set the same variables in %s",
    (selector) => {
      const [first = [], ...rest] = presetFiles.map((file) =>
        [...declarationsOf({ css: readPreset(file), selector }).keys()]
          .filter((name) => !isPresetOwnHelper({ name, file }))
          .sort(),
      );
      expect(first.length).toBeGreaterThan(0);
      for (const names of rest) expect(names).toEqual(first);
    },
  );

  it("carries the Soft values", () => {
    const soft = readPreset("soft.css");
    expect(
      Object.fromEntries(declarationsOf({ css: soft, selector: ":root" })),
    ).toMatchObject(SOFT_LIGHT);
    expect(
      Object.fromEntries(declarationsOf({ css: soft, selector: ".dark" })),
    ).toMatchObject(SOFT_DARK);
  });

  it("keeps the Original values", () => {
    const original = readPreset("original.css");
    expect(
      Object.fromEntries(declarationsOf({ css: original, selector: ":root" })),
    ).toMatchObject(ORIGINAL_LIGHT);
    expect(
      Object.fromEntries(declarationsOf({ css: original, selector: ".dark" })),
    ).toMatchObject(ORIGINAL_DARK);
  });

  it("points every Tailwind color at its variable without wrapping it in hsl()", () => {
    const mapped = declarationsOf({ css: theme, selector: "@theme inline" });
    for (const name of Object.keys(ORIGINAL_LIGHT).filter(
      (n) => n !== "--radius",
    )) {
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

  it.each(presetFiles)(
    "defines every Kosmos token the components in components/ui read, with %s",
    (file) => {
      const css = `${theme}\n${readPreset(file)}`;
      const needed = new Set(
        KOSMOS_UTILITIES.flatMap(({ pattern, variable }) =>
          [...components.matchAll(pattern)].map(([, name = ""]) =>
            variable(name),
          ),
        ),
      );
      expect(needed.size).toBeGreaterThan(0);
      const missing = [...needed].filter(
        (name) => !new RegExp(`${name}\\s*:`).test(css),
      );
      expect(missing).toEqual([]);
    },
  );

  it.each(presetFiles)(
    "lets the type roles the dashboard sizes inherit its letter spacing, with %s",
    (file) => {
      const css = `${theme}\n${readPreset(file)}`;
      expect(css).not.toMatch(
        /--text-(caption|small|body|title)--letter-spacing/,
      );
    },
  );
});
