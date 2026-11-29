import type { Element, ElementContent, Root } from 'hast';
// The `raw` node (HTML in the markdown) that remark-rehype adds to hast's types
import type {} from 'mdast-util-to-hast';

// The markdown's own steps between remark-rehype and React, run on the hast tree.

const LINE_BREAK = /^<br\s*\/?>$/i;

const lineBreak = (): Element => ({ type: 'element', tagName: 'br', properties: {}, children: [] });

// In an element, HTML is its text, and `<br>` a line break
function htmlAsText(node: ElementContent): ElementContent {
    switch (node.type) {
        case 'raw':
            return LINE_BREAK.test(node.value.trim()) ? lineBreak() : { type: 'text', value: node.value };
        case 'element':
            node.children = node.children.map(htmlAsText);
            return node;
        case 'text':
        case 'comment':
            return node;
    }
}

/**
 * Raw HTML is never rendered: a tag shows as the text it is, as the streaming parser before showed
 * it, and only `<br>` breaks the line. A block of HTML is a paragraph of that text.
 */
export function rehypeHtmlAsText() {
    return (tree: Root) => {
        tree.children = tree.children.map(node => {
            if (node.type === 'raw' && !LINE_BREAK.test(node.value.trim())) {
                return { type: 'element', tagName: 'p', properties: {}, children: [{ type: 'text', value: node.value }] };
            }
            return node.type === 'doctype' ? node : htmlAsText(node);
        });
    };
}

export type CitationLink = { url: string; title: string };

// `[1]`, or `\[1\]` as some answers escape it
const MARKER = /\\?\[(\d+)\\?\]/g;
const KEEPS_MARKERS = new Set(['a', 'pre', 'code']);

function linkedText({ value, citations }: { value: string; citations: readonly CitationLink[] }): ElementContent[] {
    const parts: ElementContent[] = [];
    let from = 0;
    for (const match of value.matchAll(MARKER)) {
        const index = Number(match[1]);
        const citation = citations[index - 1];
        if (citation === undefined) continue;
        if (match.index > from) parts.push({ type: 'text', value: value.slice(from, match.index) });
        parts.push({
            type: 'element',
            tagName: 'a',
            properties: { href: citation.url, target: '_blank', title: citation.title, className: ['citation-link'] },
            children: [{ type: 'text', value: match[0] }],
        });
        from = match.index + match[0].length;
    }
    if (parts.length === 0) return [{ type: 'text', value }];
    if (from < value.length) parts.push({ type: 'text', value: value.slice(from) });
    return parts;
}

function withCitationLinks({ node, citations }: { node: ElementContent; citations: readonly CitationLink[] }): ElementContent[] {
    if (node.type === 'text') return linkedText({ value: node.value, citations });
    if (node.type === 'element' && !KEEPS_MARKERS.has(node.tagName)) {
        node.children = node.children.flatMap(child => withCitationLinks({ node: child, citations }));
    }
    return [node];
}

/**
 * A web search answer's `[n]` markers become links to its nth citation (`citation-link`), except in
 * links and code. A marker with no citation stays text.
 */
export function rehypeCitationLinks({ citations }: { citations: readonly CitationLink[] }) {
    return (tree: Root) => {
        if (citations.length === 0) return;
        tree.children = tree.children.flatMap((node): Root['children'] => (node.type === 'doctype' ? [node] : withCitationLinks({ node, citations })));
    };
}
