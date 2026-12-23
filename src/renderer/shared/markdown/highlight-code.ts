import type { LanguageInput } from "shiki/core";

type Language = {
  name: string;
  aliases?: readonly string[];
  load?: () => Promise<{ default: LanguageInput }>;
};

const languages = {
  bash: {
    name: "Bash",
    aliases: ["sh", "shell", "zsh", "console", "shellscript"],
    load: () => import("shiki/langs/bash.mjs"),
  },
  c: { name: "C", aliases: ["h"], load: () => import("shiki/langs/c.mjs") },
  cpp: {
    name: "C++",
    aliases: ["c++", "cc", "hpp"],
    load: () => import("shiki/langs/cpp.mjs"),
  },
  csharp: {
    name: "C#",
    aliases: ["c#", "cs"],
    load: () => import("shiki/langs/csharp.mjs"),
  },
  css: { name: "CSS", load: () => import("shiki/langs/css.mjs") },
  diff: {
    name: "Diff",
    aliases: ["patch"],
    load: () => import("shiki/langs/diff.mjs"),
  },
  docker: {
    name: "Dockerfile",
    aliases: ["dockerfile"],
    load: () => import("shiki/langs/docker.mjs"),
  },
  go: {
    name: "Go",
    aliases: ["golang"],
    load: () => import("shiki/langs/go.mjs"),
  },
  graphql: {
    name: "GraphQL",
    aliases: ["gql"],
    load: () => import("shiki/langs/graphql.mjs"),
  },
  html: {
    name: "HTML",
    aliases: ["htm"],
    load: () => import("shiki/langs/html.mjs"),
  },
  java: { name: "Java", load: () => import("shiki/langs/java.mjs") },
  javascript: {
    name: "JavaScript",
    aliases: ["js", "mjs", "cjs"],
    load: () => import("shiki/langs/javascript.mjs"),
  },
  json: {
    name: "JSON",
    aliases: ["json5", "jsonc"],
    load: () => import("shiki/langs/json.mjs"),
  },
  jsx: { name: "JSX", load: () => import("shiki/langs/jsx.mjs") },
  kotlin: {
    name: "Kotlin",
    aliases: ["kt", "kts"],
    load: () => import("shiki/langs/kotlin.mjs"),
  },
  markdown: {
    name: "Markdown",
    aliases: ["md"],
    load: () => import("shiki/langs/markdown.mjs"),
  },
  php: { name: "PHP", load: () => import("shiki/langs/php.mjs") },
  python: {
    name: "Python",
    aliases: ["py"],
    load: () => import("shiki/langs/python.mjs"),
  },
  ruby: {
    name: "Ruby",
    aliases: ["rb"],
    load: () => import("shiki/langs/ruby.mjs"),
  },
  rust: {
    name: "Rust",
    aliases: ["rs"],
    load: () => import("shiki/langs/rust.mjs"),
  },
  sql: { name: "SQL", load: () => import("shiki/langs/sql.mjs") },
  swift: { name: "Swift", load: () => import("shiki/langs/swift.mjs") },
  text: { name: "Text", aliases: ["plaintext", "plain", "txt"] },
  toml: { name: "TOML", load: () => import("shiki/langs/toml.mjs") },
  tsx: { name: "TSX", load: () => import("shiki/langs/tsx.mjs") },
  typescript: {
    name: "TypeScript",
    aliases: ["ts", "mts", "cts"],
    load: () => import("shiki/langs/typescript.mjs"),
  },
  xml: {
    name: "XML",
    aliases: ["svg"],
    load: () => import("shiki/langs/xml.mjs"),
  },
  yaml: {
    name: "YAML",
    aliases: ["yml"],
    load: () => import("shiki/langs/yaml.mjs"),
  },
} as const satisfies Record<string, Language>;

type LanguageId = keyof typeof languages;

function isLanguageId(id: string): id is LanguageId {
  return Object.hasOwn(languages, id);
}

const idByName = new Map<string, LanguageId>();
for (const id of Object.keys(languages)) {
  if (!isLanguageId(id)) continue;
  const language: Language = languages[id];
  idByName.set(id, id);
  for (const alias of language.aliases ?? []) idByName.set(alias, id);
}

function findLanguage(language: string) {
  return idByName.get(language.trim().toLowerCase());
}

export function languageName(language: string): string {
  const id = findLanguage(language);
  return id ? languages[id].name : language.trim();
}

export const codeColors = {
  foreground: "var(--foreground)",
  background: "transparent",
  "token-constant": "var(--tint-amber-foreground)",
  "token-string": "var(--tint-green-foreground)",
  "token-string-expression": "var(--tint-green-foreground)",
  "token-comment": "var(--muted-foreground)",
  "token-keyword": "var(--tint-violet-foreground)",
  "token-function": "var(--tint-blue-foreground)",
  "token-parameter": "var(--foreground)",
  "token-punctuation": "var(--foreground)",
  "token-link": "var(--foreground)",
  "token-inserted": "var(--tint-green-foreground)",
  "token-deleted": "var(--tint-amber-foreground)",
  "token-changed": "var(--tint-blue-foreground)",
} as const;

const plainColor = `var(--code-foreground, ${codeColors.foreground})`;

export type CodeToken = { text: string; color?: string };

export type ColorCode = (code: string) => CodeToken[][];

async function createHighlighter() {
  const [
    { createCssVariablesTheme, createHighlighterCore },
    { createJavaScriptRegexEngine },
  ] = await Promise.all([
    import("shiki/core"),
    import("shiki/engine/javascript"),
  ]);
  return createHighlighterCore({
    themes: [
      createCssVariablesTheme({
        name: "kosmos",
        variablePrefix: "--code-",
        variableDefaults: codeColors,
        fontStyle: false,
      }),
    ],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
}

let highlighter: ReturnType<typeof createHighlighter> | undefined;
const ready = new Map<LanguageId, ColorCode>();
const loading = new Map<LanguageId, Promise<void>>();
const listeners = new Set<() => void>();

async function load({
  id,
  grammar,
}: {
  id: LanguageId;
  grammar: NonNullable<Language["load"]>;
}) {
  highlighter ??= createHighlighter();
  const [shiki, language] = await Promise.all([highlighter, grammar()]);
  await shiki.loadLanguage(language.default);
  ready.set(id, (code) =>
    shiki
      .codeToTokensBase(code, { lang: id, theme: "kosmos" })
      .map((line) =>
        line.map(({ content, color }) =>
          color === undefined || color === plainColor
            ? { text: content }
            : { text: content, color },
        ),
      ),
  );
  for (const listener of listeners) listener();
}

export function loadCodeColors(language: string): Promise<void> {
  const id = findLanguage(language);
  if (!id) return Promise.resolve();
  const { load: grammar }: Language = languages[id];
  if (!grammar || ready.has(id)) return Promise.resolve();
  const started = loading.get(id);
  if (started) return started;
  const request = load({ id, grammar }).catch(() => {
    loading.delete(id);
    highlighter = undefined;
  });
  loading.set(id, request);
  return request;
}

export function codeColorsFor(language: string | undefined): ColorCode | null {
  const id = language === undefined ? undefined : findLanguage(language);
  return (id && ready.get(id)) ?? null;
}

export function onCodeColorsReady(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
