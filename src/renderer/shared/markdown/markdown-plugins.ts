import type { Element, ElementContent, Root } from "hast";
import type {} from "mdast-util-to-hast";

const LINE_BREAK = /^<br\s*\/?>$/i;

const lineBreak = (): Element => ({
  type: "element",
  tagName: "br",
  properties: {},
  children: [],
});

function htmlAsText(node: ElementContent): ElementContent {
  switch (node.type) {
    case "raw":
      return LINE_BREAK.test(node.value.trim())
        ? lineBreak()
        : { type: "text", value: node.value };
    case "element":
      node.children = node.children.map(htmlAsText);
      return node;
    case "text":
    case "comment":
      return node;
  }
}

export function rehypeHtmlAsText() {
  return (tree: Root) => {
    tree.children = tree.children.map((node) => {
      if (node.type === "raw" && !LINE_BREAK.test(node.value.trim())) {
        return {
          type: "element",
          tagName: "p",
          properties: {},
          children: [{ type: "text", value: node.value }],
        };
      }
      return node.type === "doctype" ? node : htmlAsText(node);
    });
  };
}

const KEEPS_ITS_WORDS = new Set(["pre", "code"]);
const INLINE = new Set([
  "a",
  "br",
  "code",
  "del",
  "em",
  "img",
  "input",
  "strong",
  "sup",
]);

const isInline = (node: ElementContent): boolean =>
  node.type !== "element" || INLINE.has(node.tagName);

function withParagraph(item: Element): ElementContent[] {
  const firstBlock = item.children.findIndex((child) => !isInline(child));
  const end = firstBlock === -1 ? item.children.length : firstBlock;
  const inline = item.children.slice(0, end);
  const hasText = inline.some(
    (child) => child.type !== "text" || child.value.trim() !== "",
  );
  if (!hasText) return item.children;
  const paragraph: Element = {
    type: "element",
    tagName: "p",
    properties: {},
    children: inline,
  };
  return [paragraph, ...item.children.slice(end)];
}

const wordsOf = (value: string): ElementContent[] =>
  (value.match(/\s+|\S+/g) ?? []).map((part) =>
    part.trim() === ""
      ? { type: "text", value: part }
      : {
          type: "element",
          tagName: "span",
          properties: { className: ["new-word"] },
          children: [{ type: "text", value: part }],
        },
  );

function inWords(node: ElementContent): ElementContent[] {
  if (node.type === "text") return wordsOf(node.value);
  if (node.type !== "element" || KEEPS_ITS_WORDS.has(node.tagName))
    return [node];
  const children = node.tagName === "li" ? withParagraph(node) : node.children;
  return [{ ...node, children: children.flatMap(inWords) }];
}

export function rehypeNewWords() {
  return (tree: Root) => {
    tree.children = tree.children.flatMap((node): Root["children"] =>
      node.type === "element" ? inWords(node) : [node],
    );
  };
}

export type CitationLink = { url: string; title: string };

const MARKER = /\\?\[(\d+)\\?\]/g;
const KEEPS_MARKERS = new Set(["a", "pre", "code"]);

function linkedText({
  value,
  citations,
}: {
  value: string;
  citations: readonly CitationLink[];
}): ElementContent[] {
  const parts: ElementContent[] = [];
  let from = 0;
  for (const match of value.matchAll(MARKER)) {
    const index = Number(match[1]);
    const citation = citations[index - 1];
    if (citation === undefined) continue;
    if (match.index > from)
      parts.push({ type: "text", value: value.slice(from, match.index) });
    parts.push({
      type: "element",
      tagName: "a",
      properties: {
        href: citation.url,
        target: "_blank",
        title: citation.title,
        className: ["citation-link"],
      },
      children: [{ type: "text", value: match[0] }],
    });
    from = match.index + match[0].length;
  }
  if (parts.length === 0) return [{ type: "text", value }];
  if (from < value.length)
    parts.push({ type: "text", value: value.slice(from) });
  return parts;
}

function withCitationLinks({
  node,
  citations,
}: {
  node: ElementContent;
  citations: readonly CitationLink[];
}): ElementContent[] {
  if (node.type === "text") return linkedText({ value: node.value, citations });
  if (node.type === "element" && !KEEPS_MARKERS.has(node.tagName)) {
    node.children = node.children.flatMap((child) =>
      withCitationLinks({ node: child, citations }),
    );
  }
  return [node];
}

export function rehypeCitationLinks({
  citations,
}: {
  citations: readonly CitationLink[];
}) {
  return (tree: Root) => {
    if (citations.length === 0) return;
    tree.children = tree.children.flatMap((node): Root["children"] =>
      node.type === "doctype" ? [node] : withCitationLinks({ node, citations }),
    );
  };
}
