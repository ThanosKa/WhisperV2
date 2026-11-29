import type { Root as HastRoot } from 'hast';
import { describe, expect, test } from 'vitest';
import { rehypeCitationLinks, rehypeHtmlAsText } from '../../../src/renderer/shared/markdown/markdown-plugins';

// The shared markdown's own steps, run on the tree rehype hands them.

describe('raw HTML in an answer', () => {
    test('shows as the text it is, except a <br>, which breaks the line; a block of it is a paragraph', () => {
        const tree: HastRoot = {
            type: 'root',
            children: [
                {
                    type: 'element',
                    tagName: 'p',
                    properties: {},
                    children: [
                        { type: 'text', value: 'a ' },
                        { type: 'raw', value: '<b>' },
                        { type: 'text', value: 'bold' },
                        { type: 'raw', value: '<br />' },
                        { type: 'raw', value: '<BR>' },
                    ],
                },
                { type: 'raw', value: '<div class="x">block</div>' },
            ],
        };

        rehypeHtmlAsText()(tree);

        const br = { type: 'element', tagName: 'br', properties: {}, children: [] };
        expect(tree).toEqual({
            type: 'root',
            children: [
                {
                    type: 'element',
                    tagName: 'p',
                    properties: {},
                    children: [{ type: 'text', value: 'a ' }, { type: 'text', value: '<b>' }, { type: 'text', value: 'bold' }, br, br],
                },
                { type: 'element', tagName: 'p', properties: {}, children: [{ type: 'text', value: '<div class="x">block</div>' }] },
            ],
        });
    });
});

const CITES = [
    { url: 'https://weather.example/athens', title: 'Athens weather' },
    { url: 'https://news.example/heat', title: 'Heat wave' },
];

const link = ({ marker, index }: { marker: string; index: number }) => ({
    type: 'element',
    tagName: 'a',
    properties: {
        href: CITES[index - 1]?.url,
        target: '_blank',
        title: CITES[index - 1]?.title,
        className: ['citation-link'],
    },
    children: [{ type: 'text', value: marker }],
});

describe('citation markers', () => {
    test('[n] and \\[n\\] link to the nth citation; a marker with no citation stays text', () => {
        const tree: HastRoot = {
            type: 'root',
            children: [{ type: 'element', tagName: 'p', properties: {}, children: [{ type: 'text', value: 'Sunny [1] and hot \\[2\\]. See [3].' }] }],
        };

        rehypeCitationLinks({ citations: CITES })(tree);

        expect(tree.children[0]).toEqual({
            type: 'element',
            tagName: 'p',
            properties: {},
            children: [
                { type: 'text', value: 'Sunny ' },
                link({ marker: '[1]', index: 1 }),
                { type: 'text', value: ' and hot ' },
                link({ marker: '\\[2\\]', index: 2 }),
                { type: 'text', value: '. See [3].' },
            ],
        });
    });

    test('inside a link or code, a marker stays text', () => {
        const code = { type: 'element' as const, tagName: 'code', properties: {}, children: [{ type: 'text' as const, value: 'list[1]' }] };
        const anchor = { type: 'element' as const, tagName: 'a', properties: { href: 'https://a.example' }, children: [{ type: 'text' as const, value: 'ref [1]' }] };
        const tree: HastRoot = { type: 'root', children: [{ type: 'element', tagName: 'p', properties: {}, children: [code, anchor] }] };
        const before = structuredClone(tree);

        rehypeCitationLinks({ citations: CITES })(tree);

        expect(tree).toEqual(before);
    });

    test('with no citations, nothing changes', () => {
        const tree: HastRoot = { type: 'root', children: [{ type: 'text', value: 'Sunny [1].' }] };

        rehypeCitationLinks({ citations: [] })(tree);

        expect(tree).toEqual({ type: 'root', children: [{ type: 'text', value: 'Sunny [1].' }] });
    });
});
